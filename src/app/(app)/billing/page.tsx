import { CreditCard, LifeBuoy } from "lucide-react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { PlanCards } from "@/components/plans/PlanCards";
import { PageTitle } from "@/components/ui/Card";
import { fmt, formatDateTime } from "@/i18n/format";
import { getDictionary, getLocale } from "@/i18n/server";
import { requireUser } from "@/lib/auth/guard";
import { daysLeft, PLANS } from "@/lib/plans";
import { planUsage } from "@/server/plans";
import { myPlanOrders, myReferral } from "@/server/billing";
import { CopyLink } from "@/components/ui/CopyLink";
import { Gift } from "lucide-react";
import { CancelPlanRequest, RequestPlan } from "@/components/plans/RequestPlan";
import { formatAmount } from "@/lib/catalog";
import { CheckCircle2, Clock, XCircle } from "lucide-react";
import { planPaymentState, planPayMethods } from "@/server/planPay";

export const metadata = { title: "Tarif" };

/** Kompaniya egasi: joriy tarif, foydalanish va tariflar taqqoslanishi. Xodimlar bu sahifani ko'rmaydi. */
export default async function BillingPage({ searchParams }: { searchParams: Promise<{ paid?: string }> }) {
  const user = await requireUser("seller");
  if (user.staff) redirect("/");
  const locale = await getLocale();
  const t = getDictionary(locale);
  const p = t.plans;
  const paidId = (await searchParams).paid;
  const [usage, orders, referral, paidState] = await Promise.all([planUsage(user.id), myPlanOrders(user.id), myReferral(user.id), paidId ? planPaymentState(user.id, paidId) : null]);
  // Platformaning Payme/Click kalitlari qo'yilgan bo'lsa — tarifni darhol onlayn to'lash mumkin.
  const methods = planPayMethods();
  const b = t.billing;
  const statusText = { paid: b.statusPaid, rejected: b.statusRejected, pending: b.statusPending, cancelled: b.statusCancelled } as const;
  const sourceText = { request: b.sourceRequest, admin: b.sourceAdmin, referral: b.sourceReferral, gift: b.sourceGift, online: b.sourceOnline } as const;
  const spec = PLANS[user.plan];
  const left = daysLeft(user);
  const until = user.plan !== "free" && user.subscriptionUntil ? fmt(p.until, { date: formatDateTime(user.subscriptionUntil, locale, false) }) : user.plan !== "free" ? p.unlimited : null;
  // Chegara 0 (Bepulda xodim yo'q) — "0 / 0" va qizil chiziq o'rniga oddiy izoh.
  const of = (n: number, limit: number | null) => (limit === null ? fmt(p.ofUnlimited, { n }) : limit === 0 ? p.staffNone : fmt(p.of, { n, limit }));
  const meter = (n: number, limit: number) => Math.min(100, Math.round((n / limit) * 100));

  return (
    <section className="flex flex-col gap-5">
      <PageTitle lead={p.lead}>{p.title}</PageTitle>

      <div className="glass-card grid gap-5 rounded-2xl p-5 md:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
        <div className="flex flex-col gap-1">
          <span className="text-[12px] font-semibold tracking-wider text-muted uppercase">{p.current}</span>
          <span className="text-[24px] font-bold tracking-tight">{p.names[user.plan]}</span>
          {until && (
            <span className="text-[14px] text-muted">
              {until}
              {left !== null && ` · ${fmt(p.daysLeft, { n: left })}`}
            </span>
          )}
          {user.planTrial && left !== null && <span className="mt-1 text-[13px] text-amber-700 dark:text-amber-300">{fmt(p.trialBanner, { n: left })}</span>}
        </div>
        <div className="flex flex-col gap-3">
          <span className="text-[12px] font-semibold tracking-wider text-muted uppercase">{p.usage}</span>
          {(
            [
              [p.usageProducts, usage.products, spec.products],
              [p.usageStaff, usage.staff, spec.staff],
            ] as const
          ).map(([label, n, limit]) => (
            <div key={label} className="flex flex-col gap-1.5">
              <span className="flex justify-between gap-3 text-[14px]">
                <span>{label}</span>
                <span className={limit === 0 ? "text-muted" : "font-semibold tabular-nums"}>{of(n, limit)}</span>
              </span>
              {limit !== null && limit > 0 && (
                <span className="h-2 overflow-hidden rounded-full bg-surface-2" aria-hidden>
                  <span className={`block h-full rounded-full ${n < limit ? "bg-accent" : "bg-danger"}`} style={{ width: `${meter(n, limit)}%` }} />
                </span>
              )}
            </div>
          ))}
        </div>
      </div>

      {orders.pending && (
        <div role="status" className="flex flex-col gap-3 rounded-2xl bg-accent-soft/80 p-4 ring-1 ring-accent/25 ring-inset sm:flex-row sm:items-center">
          <Clock size={20} className="shrink-0 text-accent" aria-hidden />
          <div className="min-w-0 flex-1">
            <p className="font-semibold">{b.pendingTitle}</p>
            <p className="text-[13px] text-muted">
              {fmt(b.pendingText, { plan: p.names[orders.pending.plan], months: orders.pending.months, sum: formatAmount(orders.pending.amount) })}
            </p>
          </div>
          <CancelPlanRequest id={orders.pending.id} />
        </div>
      )}

      {paidState && (
        <div
          role="status"
          className={`flex items-start gap-3 rounded-2xl p-4 ring-1 ring-inset ${paidState === "paid" ? "bg-success-soft/70 ring-success/25" : paidState === "cancelled" ? "bg-danger-soft/70 ring-danger/25" : "bg-accent-soft/80 ring-accent/25"}`}
        >
          {paidState === "paid" ? <CheckCircle2 size={20} className="shrink-0 text-success" aria-hidden /> : paidState === "cancelled" ? <XCircle size={20} className="shrink-0 text-danger" aria-hidden /> : <Clock size={20} className="shrink-0 text-accent" aria-hidden />}
          <p className="font-semibold">{paidState === "paid" ? b.paidOk : paidState === "cancelled" ? b.paidCancelled : b.paidWait}</p>
        </div>
      )}

      <PlanCards t={t} current={user.plan} footer={(code) => (code === "free" ? null : <RequestPlan plan={code} price={PLANS[code].price} methods={methods} />)} />

      {orders.history.length > 0 && (
        <div className="glass-card flex flex-col gap-2 rounded-2xl p-5">
          <h2 className="font-semibold">{b.historyTitle}</h2>
          <ul className="flex flex-col divide-y divide-line text-[14px]">
            {orders.history.map((o) => (
              <li key={o.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 py-2.5">
                <span>
                  <b>{p.names[o.plan]}</b> · {fmt(b.months, { n: o.months })} <span className="text-muted">· {sourceText[o.source]}</span>
                </span>
                <span className="flex items-center gap-3 text-[13px]">
                  <span className={o.status === "paid" ? "text-success" : "text-danger"}>{statusText[o.status]}</span>
                  <span className="text-muted">{o.decidedAt ? formatDateTime(o.decidedAt, locale, false) : ""}</span>
                </span>
                {o.status === "rejected" && o.note && <span className="w-full text-[13px] text-danger">{o.note}</span>}
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="glass-card flex flex-col gap-3 rounded-2xl p-5 sm:flex-row sm:items-start">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-700 dark:bg-amber-400/15 dark:text-amber-300">
          <Gift size={19} aria-hidden />
        </span>
        <div className="flex min-w-0 flex-1 flex-col gap-2">
          <h2 className="font-semibold">{t.referral.title}</h2>
          <p className="text-[14px] text-muted">{t.referral.text}</p>
          <CopyLink path={`/register?ref=${referral.code}`} />
          <p className="text-[13px] text-muted">{fmt(t.referral.stats, { invited: referral.invited, rewarded: referral.rewarded })}</p>
        </div>
      </div>

      <div className="glass-card flex flex-col gap-3 rounded-2xl p-5 sm:flex-row sm:items-start">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-accent-soft text-accent">
          <CreditCard size={19} aria-hidden />
        </span>
        <div className="flex min-w-0 flex-1 flex-col gap-2">
          <h2 className="font-semibold">{p.payTitle}</h2>
          <p className="text-[14px] text-muted">{methods.length ? p.payManualOnline : p.payManual}</p>
          <Link href="/help" className="inline-flex w-fit items-center gap-1.5 text-[14px] font-semibold text-accent hover:underline">
            <LifeBuoy size={16} aria-hidden />
            {p.payRequest}
          </Link>
        </div>
      </div>
    </section>
  );
}
