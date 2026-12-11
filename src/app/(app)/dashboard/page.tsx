import { AlertTriangle, Map as MapIcon, MapPin, Plus, Warehouse } from "lucide-react";
import Link from "next/link";
import { after } from "next/server";
import { PaymentPill, StatusPill } from "@/components/orders/StatusPill";
import { Welcome } from "@/components/Welcome";
import { Alert } from "@/components/ui/Alert";
import { Card } from "@/components/ui/Card";
import { LinkButton } from "@/components/ui/LinkButton";
import { fmt } from "@/i18n/format";
import { getDictionary, getLocale } from "@/i18n/server";
import { requireUser } from "@/lib/auth/guard";
import { mapDiscoveryEnabled } from "@/lib/mapDiscovery";
import { VerifyBanner } from "@/components/seller/VerifyBanner";
import { PlanBanner } from "@/components/plans/PlanBanner";
import { formatAmount } from "@/lib/catalog";
import { listDebts } from "@/server/debts";
import { sellerOnlineMethods } from "@/server/onlinePay";
import { listOrders } from "@/server/orders";
import { listSellerProducts } from "@/server/products";
import { remindIncompleteProfile } from "@/server/profileReminder";
import { shopsMapStats } from "@/server/shopsMap";
import { lowStockAcrossPartners } from "@/server/stock";

/**
 * Kompaniya bosh sahifasi: e'tibor talab qiladigan ishlar, do'konlar xaritasi va mahsulotlar.
 * Savdo hisoboti va statistika — Analitika bo'limida.
 */
export default async function DashboardPage() {
  const user = await requireUser("seller");
  const t = getDictionary(await getLocale());
  const [products, open, partnerLow, debts, onlineMethods, mapStats] = await Promise.all([
    listSellerProducts(user.id),
    listOrders(user, { status: "open", limit: 8 }),
    lowStockAcrossPartners(user.id),
    listDebts(user),
    sellerOnlineMethods(user.id),
    shopsMapStats(user.demo),
  ]);
  const lowOwn = products.filter((p) => p.stock < p.minOrder);
  // Profil to'liq bo'lmasa — haftada bir marta bildirishnoma (sahifani kutdirmaydi).
  after(() => remindIncompleteProfile(user.id));

  return (
    <div className="flex flex-col gap-5">
      <Welcome user={user} />
      <VerifyBanner user={user} t={t} />
      <PlanBanner user={user} t={t} />
      {onlineMethods.length === 0 && (
        <Alert tone="info">
          {t.onlinePay.connectHint}{" "}
          <Link href="/profile#online-pay" className="font-semibold underline">
            {t.onlinePay.connectLink}
          </Link>
        </Alert>
      )}
      {debts.totalOverdue > 0 && (
        <Alert>
          <Link href="/debts" className="hover:underline">
            {fmt(t.dashboard.overdueAlert, { n: debts.overdueCount, sum: formatAmount(debts.totalOverdue) })}
          </Link>
        </Alert>
      )}

      {/* Do'konlar xaritasi: hamkorlar, yangi do'konlar va OpenStreetMap'dagi do'konlar. */}
      <section className="glass-card relative flex flex-col gap-4 overflow-hidden rounded-2xl p-5 sm:flex-row sm:items-center">
        <span className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-accent-soft text-accent">
          <MapIcon size={24} aria-hidden />
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="text-[17px] font-semibold">{t.map.cardTitle}</h2>
          <p className="mt-1 text-[14px] text-muted">{mapDiscoveryEnabled() ? t.map.cardText : t.map.cardTextPlatform}</p>
          <p className="mt-1.5 text-[13px] font-medium">{fmt(t.map.cardStats, { total: mapStats.total, mapped: mapStats.mapped })}</p>
        </div>
        <LinkButton href="/map" className="shrink-0">
          <MapPin size={16} aria-hidden />
          {t.map.open}
        </LinkButton>
      </section>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="flex flex-col gap-2.5">
          <div className="flex items-center justify-between">
            <h3 className="font-semibold">{t.dashboard.attention}</h3>
            <Link href="/orders?status=open" className="text-[13px] font-semibold text-accent hover:underline">
              {t.dashboard.all}
            </Link>
          </div>
          {open.length === 0 ? (
            <p className="text-[14px] text-muted">{t.dashboard.noOpen}</p>
          ) : (
            open.map((o) => (
              <Link key={o.id} href={`/orders/${o.id}`} className="flex flex-wrap items-center gap-2 rounded-lg px-2 py-2 hover:bg-surface-2">
                <b className="tabular-nums">№{o.number}</b>
                <span className="min-w-0 flex-1 truncate text-[14px]">{o.buyer.name}</span>
                <StatusPill status={o.status} t={t} />
                <PaymentPill status={o.paymentStatus} t={t} />
              </Link>
            ))
          )}
        </Card>

        <Card className="flex flex-col gap-2.5">
          <h3 className="flex items-center gap-2 font-semibold">
            <Warehouse size={18} aria-hidden />
            {t.dashboard.partnerStock}
          </h3>
          {partnerLow.length === 0 ? (
            <p className="text-[14px] text-muted">{t.dashboard.partnerStockEmpty}</p>
          ) : (
            partnerLow.map((p) => (
              <Link key={p.buyerId} href={`/analytics?shop=${p.buyerId}`} className="flex items-center justify-between gap-2 rounded-lg px-2 py-2 hover:bg-surface-2">
                <span className="truncate">{p.buyerName}</span>
                <span className="text-[13px] font-semibold text-danger">{fmt(t.stock.lowCount, { n: p.items })}</span>
              </Link>
            ))
          )}
        </Card>
      </div>

      <Card className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="font-semibold">{t.products.title}</h3>
          <p className="text-[14px] text-muted">
            {fmt(t.dashboard.productsLine, { n: products.length })}
            {lowOwn.length > 0 && (
              <span className="ml-2 inline-flex items-center gap-1 font-semibold text-danger">
                <AlertTriangle size={14} aria-hidden />
                {fmt(t.dashboard.ownLow, { n: lowOwn.length })}
              </span>
            )}
          </p>
        </div>
        <div className="flex gap-2">
          <LinkButton href="/products" variant="secondary">
            {t.dashboard.all}
          </LinkButton>
          <LinkButton href="/products/new">
            <Plus size={16} aria-hidden />
            {t.products.add}
          </LinkButton>
        </div>
      </Card>
    </div>
  );
}
