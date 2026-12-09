import "server-only";
import { isValidObjectId } from "mongoose";
import { AppError } from "@/lib/api";
import { forgetSessionUser, type SessionUser } from "@/lib/auth/session";
import { connectDb, withTransaction } from "@/lib/db";
import { PLANS } from "@/lib/plans";
import { nextSeq } from "@/models/Counter";
import type { OnlineProvider } from "@/models/OnlinePayment";
import { PlanOrder } from "@/models/PlanOrder";
import { PlanPayment, type PlanPaymentDoc } from "@/models/PlanPayment";
import { User } from "@/models/User";
import { applyPlanTo } from "./billing";
import { notify, audit } from "./notify";
import { clickError, clickSign, E, PAYME_TIMEOUT_MS, PaymeError, paymeHost, paymeState, sameSecret, type ClickFields } from "./onlinePay";
import { forgetHiddenSellers } from "./products";

type PaidPlan = "standard" | "premium";

/* ------------------------------------------------------------------ */
/* Platformaning o'z Payme/Click hisobi (Vercel muhit o'zgaruvchilari) */
/* ------------------------------------------------------------------ */

/**
 * Tarif to'lovlari platforma egasining hisobiga tushadi. Kalitlar faqat serverda (Vercel → Environment Variables):
 * PAYME_MERCHANT_ID, PAYME_KEY — Payme Business kassasi; CLICK_SERVICE_ID, CLICK_MERCHANT_ID, CLICK_SECRET_KEY — Click.
 * Kalit qo'yilmagan usul Tarif sahifasida ko'rinmaydi (qo'lda so'rov ishlashda davom etadi).
 */
function config() {
  const env = (k: string) => process.env[k]?.trim() ?? "";
  const payme = env("PAYME_MERCHANT_ID") && env("PAYME_KEY") ? { merchantId: env("PAYME_MERCHANT_ID"), key: env("PAYME_KEY") } : null;
  const click =
    env("CLICK_SERVICE_ID") && env("CLICK_MERCHANT_ID") && env("CLICK_SECRET_KEY")
      ? { serviceId: env("CLICK_SERVICE_ID"), merchantId: env("CLICK_MERCHANT_ID"), secret: env("CLICK_SECRET_KEY") }
      : null;
  return { payme, click };
}

/** Tarifni qaysi usullar bilan onlayn to'lash mumkin. */
export function planPayMethods(): OnlineProvider[] {
  const c = config();
  return [...(c.payme ? (["payme"] as const) : []), ...(c.click ? (["click"] as const) : [])];
}

/** Kompaniya egasi "Payme/Click orqali to'lash"ni bosdi: hisob ochiladi va to'lov sahifasi manzili qaytadi. */
export async function startPlanPayment(user: SessionUser, plan: PaidPlan, months: number, provider: OnlineProvider, origin: string): Promise<{ url: string }> {
  if (user.role !== "seller" || user.staff) throw new AppError("FORBIDDEN");
  const c = config();
  const creds = provider === "payme" ? c.payme : c.click;
  if (!creds) throw new AppError("NOT_FOUND");
  await connectDb();
  const amount = PLANS[plan].price * months;
  // Shu tarif va muddatga ochiq hisob bo'lsa — qayta ishlatiladi; boshqa ochiq hisoblar yopiladi.
  let invoice = await PlanPayment.findOne({ company: user.id, provider, plan, months, amount, state: "created" }).lean<PlanPaymentDoc>();
  if (!invoice) {
    await PlanPayment.updateMany({ company: user.id, state: "created" }, { $set: { state: "cancelled", cancelledAt: new Date() } });
    invoice = (await PlanPayment.create({ provider, company: user.id, plan, months, amount })).toObject() as PlanPaymentDoc;
  }
  const back = `${origin}/billing?paid=${invoice._id}`;
  if (provider === "payme") {
    const params = `m=${c.payme!.merchantId};ac.order_id=${invoice._id};a=${invoice.amount * 100};c=${back}`;
    return { url: `${paymeHost()}/${Buffer.from(params, "utf8").toString("base64")}` };
  }
  const q = new URLSearchParams({ service_id: c.click!.serviceId, merchant_id: c.click!.merchantId, amount: String(invoice.amount), transaction_param: String(invoice._id), return_url: back });
  return { url: `https://my.click.uz/services/pay?${q}` };
}

/** To'lovdan qaytgach Tarif sahifasi uchun: hisob holati (faqat o'z kompaniyasiniki). */
export async function planPaymentState(companyId: string, id: string): Promise<PlanPaymentDoc["state"] | null> {
  if (!isValidObjectId(id)) return null;
  await connectDb();
  return (await PlanPayment.findOne({ _id: id, company: companyId }, { state: 1 }).lean())?.state ?? null;
}

/**
 * Hisob to'landi: tarif yoqiladi va jurnalga yoziladi — bitta tranzaksiyada. Takror chaqirilsa hech narsa qilmaydi.
 * Tarif narxi o'zgargan bo'lsa ham to'langan summa bo'yicha (hisob ochilgandagi tarif va muddat) yoqiladi.
 */
async function markPlanPaid(invoice: PlanPaymentDoc): Promise<boolean> {
  const done = await withTransaction(async (session) => {
    const res = await PlanPayment.updateOne({ _id: invoice._id, state: "pending" }, { $set: { state: "paid", paidAt: new Date() } }, { session });
    if (res.modifiedCount !== 1) return false;
    const company = await User.findById(invoice.company).session(session);
    if (!company) return true;
    applyPlanTo(company, invoice.plan, invoice.months);
    await company.save({ session });
    const [order] = await PlanOrder.create(
      [
        {
          company: invoice.company,
          plan: invoice.plan,
          months: invoice.months,
          amount: invoice.amount,
          paidAmount: invoice.amount,
          status: "paid",
          source: "online",
          note: invoice.provider === "payme" ? "Payme" : "Click",
          decidedAt: new Date(),
        },
      ],
      { session },
    );
    await PlanPayment.updateOne({ _id: invoice._id }, { $set: { planOrder: order!._id } }, { session });
    return true;
  });
  if (done) {
    forgetSessionUser(String(invoice.company));
    forgetHiddenSellers();
    const fresh = await User.findById(invoice.company, { subscriptionUntil: 1 }).lean();
    await notify(invoice.company, "planChanged", { plan: invoice.plan, until: fresh?.subscriptionUntil?.toISOString().slice(0, 10) ?? "" }, "/billing");
    await audit(String(invoice.company), "pay.plan.online", `planPayment:${invoice._id}`, { plan: invoice.plan, months: invoice.months, amount: invoice.amount, provider: invoice.provider });
  }
  return done;
}

/* ------------------------------------------------------------------ */
/* Payme Merchant API — /api/v1/pay/plan/payme                          */
/* ------------------------------------------------------------------ */

type RpcRequest = { id?: number | string; method?: string; params?: Record<string, unknown> };
const ms = (d: Date | null | undefined) => (d ? d.getTime() : 0);

export async function handlePlanPayme(authorization: string | null, body: unknown): Promise<Record<string, unknown>> {
  const rpc = (body ?? {}) as RpcRequest;
  const id = rpc.id ?? null;
  try {
    const key = config().payme?.key;
    const sent = authorization?.startsWith("Basic ") ? Buffer.from(authorization.slice(6), "base64").toString("utf8") : "";
    if (!key || !sameSecret(sent, `Paycom:${key}`)) throw E.auth();
    if (!body || typeof body !== "object") throw E.parse();
    await connectDb();
    return { jsonrpc: "2.0", id, result: await paymeMethod(rpc.method ?? "", rpc.params ?? {}) };
  } catch (error) {
    if (error instanceof PaymeError) return { jsonrpc: "2.0", id, error: { code: error.code, message: { uz: error.uz, ru: error.ru, en: error.en }, ...(error.data ? { data: error.data } : {}) } };
    console.error("plan payme", error);
    return { jsonrpc: "2.0", id, error: { code: -32400, message: { uz: "Tizim xatosi", ru: "Системная ошибка", en: "System error" } } };
  }
}

async function invoiceFor(p: Record<string, unknown>): Promise<PlanPaymentDoc> {
  const invoiceId = String(((p.account ?? {}) as Record<string, unknown>).order_id ?? "");
  if (!isValidObjectId(invoiceId)) throw E.account();
  const invoice = await PlanPayment.findOne({ _id: invoiceId, provider: "payme" }).lean<PlanPaymentDoc>();
  if (!invoice) throw E.account();
  return invoice;
}

/** Hisob hali to'lanishi mumkinmi: kompaniya bor va bloklanmagan. */
async function companyActive(invoice: PlanPaymentDoc): Promise<boolean> {
  return Boolean(await User.exists({ _id: invoice.company, role: "seller", blocked: { $ne: true } }));
}

const byTx = (txId: unknown) => PlanPayment.findOne({ provider: "payme", providerId: String(txId ?? "") }).lean<PlanPaymentDoc>();

async function paymeMethod(method: string, p: Record<string, unknown>): Promise<Record<string, unknown>> {
  switch (method) {
    case "CheckPerformTransaction": {
      const invoice = await invoiceFor(p);
      if (Number(p.amount) !== invoice.amount * 100) throw E.amount();
      if (invoice.state === "pending") throw E.busy();
      if (invoice.state !== "created" || !(await companyActive(invoice))) throw E.account("Hisob yopilgan");
      return { allow: true };
    }
    case "CreateTransaction": {
      const txId = String(p.id ?? "");
      if (!txId) throw E.notFound();
      const existing = await byTx(txId);
      if (existing) {
        if (existing.state !== "pending") throw E.cannot();
        if (Date.now() - ms(existing.pendingAt) > PAYME_TIMEOUT_MS) {
          await PlanPayment.updateOne({ _id: existing._id, state: "pending" }, { $set: { state: "cancelled", cancelledAt: new Date(), reason: 4 } });
          throw E.cannot();
        }
        return { create_time: ms(existing.pendingAt), transaction: String(existing._id), state: 1 };
      }
      const invoice = await invoiceFor(p);
      if (Number(p.amount) !== invoice.amount * 100) throw E.amount();
      if (invoice.state === "pending") throw E.busy();
      if (invoice.state !== "created" || !(await companyActive(invoice))) throw E.account("Hisob yopilgan");
      const now = new Date();
      const res = await PlanPayment.updateOne({ _id: invoice._id, state: "created" }, { $set: { state: "pending", providerId: txId, providerTime: Number(p.time) || now.getTime(), pendingAt: now } });
      if (res.modifiedCount !== 1) throw E.busy();
      return { create_time: now.getTime(), transaction: String(invoice._id), state: 1 };
    }
    case "PerformTransaction": {
      const invoice = await byTx(p.id);
      if (!invoice) throw E.notFound();
      if (invoice.state === "pending") {
        if (Date.now() - ms(invoice.pendingAt) > PAYME_TIMEOUT_MS) {
          await PlanPayment.updateOne({ _id: invoice._id, state: "pending" }, { $set: { state: "cancelled", cancelledAt: new Date(), reason: 4 } });
          throw E.cannot();
        }
        await markPlanPaid(invoice);
      }
      const fresh = (await PlanPayment.findById(invoice._id).lean<PlanPaymentDoc>())!;
      if (fresh.state !== "paid") throw E.cannot();
      return { transaction: String(fresh._id), perform_time: ms(fresh.paidAt), state: 2 };
    }
    case "CancelTransaction": {
      const invoice = await byTx(p.id);
      if (!invoice) throw E.notFound();
      // Tarif yoqilgan (xizmat ko'rsatilgan) — avtomatik bekor qilinmaydi; qaytarish administrator orqali.
      if (invoice.state === "paid") throw E.delivered();
      if (invoice.state === "pending") await PlanPayment.updateOne({ _id: invoice._id, state: "pending" }, { $set: { state: "cancelled", cancelledAt: new Date(), reason: Number(p.reason) || null } });
      const fresh = (await PlanPayment.findById(invoice._id).lean<PlanPaymentDoc>())!;
      return { transaction: String(fresh._id), cancel_time: ms(fresh.cancelledAt), state: paymeState(fresh) };
    }
    case "CheckTransaction": {
      const invoice = await byTx(p.id);
      if (!invoice) throw E.notFound();
      return {
        create_time: ms(invoice.pendingAt),
        perform_time: ms(invoice.paidAt),
        cancel_time: ms(invoice.cancelledAt),
        transaction: String(invoice._id),
        state: paymeState(invoice),
        reason: invoice.reason ?? null,
      };
    }
    case "GetStatement": {
      const rows = await PlanPayment.find({ provider: "payme", providerTime: { $gte: Number(p.from) || 0, $lte: Number(p.to) || Date.now() } })
        .sort({ providerTime: 1 })
        .lean<PlanPaymentDoc[]>();
      return {
        transactions: rows.map((i) => ({
          id: i.providerId,
          time: i.providerTime,
          amount: i.amount * 100,
          account: { order_id: String(i._id) },
          create_time: ms(i.pendingAt),
          perform_time: ms(i.paidAt),
          cancel_time: ms(i.cancelledAt),
          transaction: String(i._id),
          state: paymeState(i),
          reason: i.reason ?? null,
        })),
      };
    }
    default:
      throw E.method();
  }
}

/* ------------------------------------------------------------------ */
/* Click SHOP API — /api/v1/pay/plan/click/{prepare,complete}           */
/* ------------------------------------------------------------------ */

export async function handlePlanClick(action: "0" | "1", f: ClickFields): Promise<Record<string, unknown>> {
  const echo = { click_trans_id: f.click_trans_id ?? null, merchant_trans_id: f.merchant_trans_id ?? null };
  try {
    const required = ["click_trans_id", "service_id", "click_paydoc_id", "merchant_trans_id", "amount", "action", "error", "sign_time", "sign_string", ...(action === "1" ? ["merchant_prepare_id"] : [])];
    if (required.some((k) => f[k] === undefined || f[k] === "")) return { ...echo, ...clickError(-8, "Error in request from click") };
    const c = config().click;
    if (!c || f.service_id !== c.serviceId || !sameSecret(clickSign(f, c.secret), (f.sign_string ?? "").toLowerCase())) return { ...echo, ...clickError(-1, "SIGN CHECK FAILED!") };
    if (f.action !== action) return { ...echo, ...clickError(-3, "Action not found") };
    if (!isValidObjectId(f.merchant_trans_id)) return { ...echo, ...clickError(-5, "Order does not exist") };
    await connectDb();
    const invoice = await PlanPayment.findOne({ _id: f.merchant_trans_id, provider: "click" }).lean<PlanPaymentDoc>();
    if (!invoice) return { ...echo, ...clickError(-5, "Order does not exist") };
    if (Math.abs(Number(f.amount) - invoice.amount) > 0.01) return { ...echo, ...clickError(-2, "Incorrect parameter amount") };
    if (invoice.state === "paid") return { ...echo, ...clickError(-4, "Already paid") };
    if (invoice.state === "cancelled") return { ...echo, ...clickError(-9, "Transaction cancelled") };

    if (action === "0") {
      if (!(await companyActive(invoice))) {
        await PlanPayment.updateOne({ _id: invoice._id }, { $set: { state: "cancelled", cancelledAt: new Date() } });
        return { ...echo, ...clickError(-9, "Transaction cancelled") };
      }
      if (invoice.state === "pending" && invoice.providerId !== f.click_trans_id) return { ...echo, ...clickError(-9, "Transaction cancelled") };
      const prepareId = invoice.prepareId ?? (await nextSeq("clickPrepare", 0));
      await PlanPayment.updateOne({ _id: invoice._id }, { $set: { state: "pending", providerId: f.click_trans_id, prepareId, pendingAt: invoice.pendingAt ?? new Date() } });
      return { ...echo, merchant_prepare_id: prepareId, ...clickError(0, "Success") };
    }

    if (invoice.state !== "pending" || String(invoice.prepareId) !== f.merchant_prepare_id || invoice.providerId !== f.click_trans_id) return { ...echo, ...clickError(-6, "Transaction does not exist") };
    if (Number(f.error) < 0) {
      await PlanPayment.updateOne({ _id: invoice._id, state: "pending" }, { $set: { state: "cancelled", cancelledAt: new Date(), reason: Number(f.error) } });
      return { ...echo, ...clickError(-9, "Transaction cancelled") };
    }
    await markPlanPaid(invoice);
    return { ...echo, merchant_confirm_id: invoice.prepareId, ...clickError(0, "Success") };
  } catch (error) {
    console.error("plan click", error);
    return { ...echo, ...clickError(-7, "Failed to update user") };
  }
}
