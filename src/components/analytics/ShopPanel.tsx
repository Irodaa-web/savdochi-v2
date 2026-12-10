import { BadgeCheck, Handshake, MapPin, Phone, ReceiptText, Warehouse, X } from "lucide-react";
import Link from "next/link";
import { StartChatButton } from "@/components/chat/StartChatButton";
import { PaymentPill, StatusPill } from "@/components/orders/StatusPill";
import { PartnerTerms } from "@/components/partners/PartnerTerms";
import { ActionButton } from "@/components/ui/ActionButton";
import { Avatar } from "@/components/ui/Avatar";
import { Pill } from "@/components/ui/Card";
import type { Dictionary } from "@/i18n/dictionaries/uz";
import { fmt, formatDateTime } from "@/i18n/format";
import type { SessionUser } from "@/lib/auth/session";
import { formatAmount } from "@/lib/catalog";
import { formatPhone } from "@/lib/phone";
import { listOrders } from "@/server/orders";
import { findPartnership } from "@/server/partners";
import { getProfile } from "@/server/profile";
import type { ShopRow } from "@/server/sellerShops";
import { partnerStock } from "@/server/stock";

/**
 * Analitikada tanlangan do'kon (o'ngdan ochiladigan panel): ma'lumotlar, hamkorlik (so'rovni qabul qilish,
 * chegirma va nasiya shartlari), qarz, ombordagi kam qolganlar, buyurtmalar va chat.
 */
export async function ShopPanel({ user, shopId, row, closeHref, t, locale }: { user: SessionUser; shopId: string; row: ShopRow | null; closeHref: string; t: Dictionary; locale: string }) {
  const buyer = await getProfile(shopId);
  if (!buyer || buyer.role !== "buyer") return null;
  const [partnership, stock, orders] = await Promise.all([findPartnership(user.id, shopId), partnerStock(user.id, shopId), listOrders(user, { partnerId: shopId, limit: 10 })]);
  const s = t.shops;
  const status = partnership?.status;
  const incoming = status === "pending" && partnership?.requestedBy === "buyer";
  const low = stock?.filter((x) => x.low) ?? [];
  const units = t.units as Record<string, string>;
  const pid = partnership ? String(partnership._id) : "";

  return (
    <>
      <Link href={closeHref} scroll={false} aria-label={t.common.close} className="fixed inset-0 z-40 bg-[rgb(7_13_26/0.35)] backdrop-blur-[2px]" />
      <aside aria-label={buyer.name} className="glass-strong fixed inset-y-0 right-0 z-50 flex w-full max-w-[440px] flex-col overflow-y-auto shadow-[var(--c-shadow-lg)]">
        <div className="flex items-start gap-3 border-b border-line p-5">
          <Avatar name={buyer.name} src={buyer.logo} size="lg" />
          <div className="min-w-0 flex-1">
            <h2 className="flex items-center gap-1.5 text-[18px] font-bold">
              <span className="truncate">{buyer.name}</span>
              {buyer.verified && <BadgeCheck size={17} className="shrink-0 text-accent" aria-label={t.catalog.verified} />}
            </h2>
            <p className="mt-0.5 flex items-center gap-1 text-[13px] text-muted">
              <MapPin size={13} aria-hidden />
              {buyer.profile.address || t.regions[buyer.region]}
            </p>
            {status === "active" && (
              <a href={`tel:${buyer.phone}`} className="mt-0.5 inline-flex items-center gap-1 text-[13px] font-semibold text-accent hover:underline">
                <Phone size={13} aria-hidden />
                {formatPhone(buyer.phone)}
              </a>
            )}
          </div>
          <Link href={closeHref} scroll={false} aria-label={t.common.close} className="flex size-9 shrink-0 items-center justify-center rounded-xl text-muted hover:bg-surface-2">
            <X size={18} aria-hidden />
          </Link>
        </div>

        <div className="flex flex-col gap-5 p-5">
          {/* Hamkorlik */}
          <section className="flex flex-col gap-2.5">
            <div className="flex items-center justify-between gap-2">
              <h3 className="flex items-center gap-2 font-semibold">
                <Handshake size={17} aria-hidden />
                {s.partnership}
              </h3>
              {status && <Pill tone={status === "active" ? "success" : status === "rejected" ? "danger" : "accent"}>{incoming ? s.statusIncoming : t.partners.status[status]}</Pill>}
            </div>
            {incoming ? (
              <div className="flex flex-wrap gap-2">
                <ActionButton path={`/api/v1/partnerships/${pid}`} method="PATCH" body={{ action: "accept" }}>
                  {t.partners.accept}
                </ActionButton>
                <ActionButton path={`/api/v1/partnerships/${pid}`} method="PATCH" body={{ action: "reject" }} variant="secondary">
                  {t.partners.reject}
                </ActionButton>
              </div>
            ) : status === "active" ? (
              <>
                {(partnership!.discount > 0 || partnership!.terms || (partnership!.creditLimit ?? 0) > 0) && (
                  <p className="rounded-lg bg-surface-2 px-3 py-2 text-[13px]">
                    {partnership!.discount > 0 && <b>{fmt(t.partners.discountNote, { n: partnership!.discount })}. </b>}
                    {(partnership!.creditLimit ?? 0) > 0 && <b>{fmt(t.partners.creditNote, { limit: formatAmount(partnership!.creditLimit ?? 0), days: partnership!.paymentDays ?? 14 })}. </b>}
                    {partnership!.terms}
                  </p>
                )}
                <PartnerTerms id={pid} discount={partnership!.discount} terms={partnership!.terms} creditLimit={partnership!.creditLimit ?? 0} paymentDays={partnership!.paymentDays ?? 14} />
              </>
            ) : status === "pending" ? (
              <p className="text-[13px] text-muted">{s.waitingShop}</p>
            ) : (
              <ActionButton path="/api/v1/partnerships" body={{ partnerId: shopId }} className="w-fit">
                {t.partners.request}
              </ActionButton>
            )}
          </section>

          {/* Raqamlar */}
          <dl className="grid grid-cols-2 gap-2">
            {[
              [s.totalOrders, String(row?.totalOrders ?? 0)],
              [s.periodSales, formatAmount(row?.periodValue ?? 0)],
              [s.debt, formatAmount(row?.debt ?? 0)],
              [s.overdue, formatAmount(row?.overdue ?? 0)],
            ].map(([label, value], i) => (
              <div key={label} className="rounded-xl bg-surface-2/60 px-3 py-2.5">
                <dt className="text-[12px] text-muted">{label}</dt>
                <dd className={`mt-0.5 text-[16px] font-bold tabular-nums ${i >= 2 && value !== "0" ? "text-danger" : ""}`}>{value}</dd>
              </div>
            ))}
          </dl>

          <div className="flex flex-wrap gap-2">
            <StartChatButton partnerId={shopId} />
            {(row?.debt ?? 0) > 0 && (
              <Link href={`/debts/${shopId}`} className="inline-flex h-10 items-center gap-2 rounded-xl border border-line px-4 text-[14px] font-semibold hover:border-accent/40 hover:text-accent">
                <ReceiptText size={16} aria-hidden />
                {s.ledger}
              </Link>
            )}
          </div>

          {/* Do'kon ombori (do'kon ruxsat bergan bo'lsa) */}
          {stock !== null && (
            <section className="flex flex-col gap-2">
              <h3 className="flex items-center gap-2 font-semibold">
                <Warehouse size={17} aria-hidden />
                {t.stock.partnerTitle}
                {low.length > 0 && <Pill tone="danger">{fmt(t.stock.lowCount, { n: low.length })}</Pill>}
              </h3>
              {low.length === 0 ? (
                <p className="text-[13px] text-muted">{s.stockOk}</p>
              ) : (
                <ul className="flex flex-col gap-1 text-[13px]">
                  {low.map((x) => (
                    <li key={x.id} className="flex justify-between gap-2">
                      <span className="truncate">{x.name}</span>
                      <b className="shrink-0 text-danger tabular-nums">
                        {x.quantity} {units[x.unit] ?? x.unit}
                      </b>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          )}

          {/* Buyurtmalar */}
          <section className="flex flex-col gap-2">
            <h3 className="font-semibold">{s.recentOrders}</h3>
            {orders.length === 0 ? (
              <p className="text-[13px] text-muted">{t.orders.empty}</p>
            ) : (
              <ul className="-mx-2 flex flex-col">
                {orders.map((o) => (
                  <li key={o.id}>
                    <Link href={`/orders/${o.id}`} className="flex flex-col gap-1.5 rounded-lg px-2 py-2 text-[13px] hover:bg-accent-soft/60">
                      <span className="flex items-center gap-2">
                        <b className="tabular-nums">№{o.number}</b>
                        <span className="flex-1 text-muted">{formatDateTime(o.createdAt, locale, false)}</span>
                        <b className="tabular-nums">{formatAmount(o.total)}</b>
                      </span>
                      <span className="flex flex-wrap gap-1.5">
                        <StatusPill status={o.status} t={t} />
                        <PaymentPill status={o.paymentStatus} t={t} />
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </aside>
    </>
  );
}
