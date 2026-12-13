import { MapPin } from "lucide-react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { StatusPill } from "@/components/orders/StatusPill";
import { Welcome } from "@/components/Welcome";
import { Card, Stat } from "@/components/ui/Card";
import { formatDateTime } from "@/i18n/format";
import { getDictionary, getLocale } from "@/i18n/server";
import { requireUser } from "@/lib/auth/guard";
import { formatAmount } from "@/lib/catalog";
import { listDebts } from "@/server/debts";
import { listOrders } from "@/server/orders";
import { getProfile } from "@/server/profile";
import { remindMissingLocation } from "@/server/profileReminder";
import { listMyStock } from "@/server/stock";

/**
 * Bosh sahifa. Sotuvchi — o'z paneliga (/dashboard) yo'naltiriladi.
 * Xaridor uchun shu sahifa: qarz holati (bosilsa — Qarzlar), ochiq buyurtmalar va kam qolgan mahsulotlar.
 */
export default async function Home() {
  const user = await requireUser();
  if (user.role === "seller") redirect("/dashboard");
  const locale = await getLocale();
  const t = getDictionary(locale);
  const [debts, open, stock, profile] = await Promise.all([listDebts(user), listOrders(user, { status: "open", limit: 4 }), listMyStock(user.id), getProfile(user.id)]);
  // Kompaniyalar xaritasida faqat joylashuvi belgilangan do'konlar ko'rinadi.
  const noLocation = profile ? profile.profile.lat == null || profile.profile.lng == null : false;
  if (noLocation) after(() => remindMissingLocation(user.id));
  const low = stock.filter((r) => r.low).slice(0, 5);
  const units = t.units as Record<string, string>;

  return (
    <div className="flex flex-col gap-6">
      <Welcome user={user} />

      {noLocation && (
        <Link href="/profile#location" className="glass-card flex items-center gap-3 rounded-2xl border-accent/30 p-4 transition-colors hover:border-accent/60">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-accent-soft text-accent">
            <MapPin size={20} aria-hidden />
          </span>
          <span className="min-w-0 flex-1">
            <b className="block text-[14px]">{t.home.locationTitle}</b>
            <span className="text-[13px] text-muted">{t.home.locationText}</span>
          </span>
          <span className="shrink-0 text-[13px] font-semibold text-accent">{t.home.locationAction}</span>
        </Link>
      )}

      <div className="grid grid-cols-2 gap-3">
        <Stat label={t.debts.outstanding} value={formatAmount(debts.totalOutstanding)} href="/debts" />
        <Stat label={t.debts.overdue} value={formatAmount(debts.totalOverdue)} tone={debts.totalOverdue ? "danger" : undefined} href="/debts" />
      </div>


      <section className="grid gap-5 lg:grid-cols-2">
        <Card className="flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <h2 className="font-semibold">{t.home.openOrders}</h2>
            <Link href="/orders" className="text-[13px] font-semibold text-accent hover:underline">
              {t.home.viewAll}
            </Link>
          </div>
          {open.length === 0 ? (
            <p className="text-[14px] text-muted">{t.home.noOpenOrders}</p>
          ) : (
            <ul className="flex flex-col divide-y divide-line">
              {open.map((o) => (
                <li key={o.id}>
                  <Link href={`/orders/${o.id}`} className="flex items-center justify-between gap-3 py-2.5 text-[14px] hover:text-accent">
                    <span className="flex flex-col">
                      <b>№{o.number}</b>
                      <span className="text-[12px] text-muted">
                        {o.seller.name} · {formatDateTime(o.createdAt, locale, false)}
                      </span>
                    </span>
                    <span className="flex items-center gap-2">
                      <StatusPill status={o.status} t={t} />
                      <span className="font-semibold tabular-nums">{formatAmount(o.total)}</span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card className="flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <h2 className="font-semibold">{t.home.lowStock}</h2>
            <Link href="/stock" className="text-[13px] font-semibold text-accent hover:underline">
              {t.home.viewAll}
            </Link>
          </div>
          {low.length === 0 ? (
            <p className="text-[14px] text-muted">{t.home.noLowStock}</p>
          ) : (
            <ul className="flex flex-col divide-y divide-line">
              {low.map((r) => (
                <li key={r.id} className="flex items-center justify-between gap-3 py-2.5 text-[14px]">
                  <Link href={`/catalog/${r.productId}`} className="font-medium hover:text-accent">
                    {r.name}
                  </Link>
                  <span className="flex items-center gap-1.5">
                    <b className="tabular-nums text-danger">{r.quantity}</b>
                    <span className="text-[12px] text-muted">{units[r.unit] ?? r.unit}</span>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </section>

    </div>
  );
}
