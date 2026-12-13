import clsx from "clsx";
import { CalendarRange, Clock, Gauge, Layers, MapPin, PackageX, Store, TrendingUp, Truck } from "lucide-react";
import Link from "next/link";
import { BarList } from "@/components/analytics/BarList";
import { DeltaStat } from "@/components/analytics/DeltaStat";
import { DailySalesChart } from "@/components/dashboard/DailySalesChart";
import { Card, PageTitle } from "@/components/ui/Card";
import { SideCard } from "@/components/ui/SideCard";
import type { Dictionary } from "@/i18n/dictionaries/uz";
import { fmt, formatDay, formatMonth } from "@/i18n/format";
import { getDictionary, getLocale } from "@/i18n/server";
import { requireUser } from "@/lib/auth/guard";
import { planHas } from "@/lib/plans";
import { PlanLocked } from "@/components/plans/PlanLocked";
import { formatAmount } from "@/lib/catalog";
import { AnnounceButton } from "@/components/analytics/AnnounceButton";
import { ShopList } from "@/components/analytics/ShopList";
import { ShopPanel } from "@/components/analytics/ShopPanel";
import { BuyerOrderTabs } from "@/components/orders/BuyerOrderTabs";
import { TopProductsList } from "@/components/dashboard/TopProductsList";
import { buyerAnalytics, change, PERIODS, periodOf, rangeFor, sellerAnalytics, type Period, type TrendPoint } from "@/server/analytics";
import { announceProducts } from "@/server/announce";
import { listSellerProducts } from "@/server/products";
import { topSellingProducts } from "@/server/reports";
import { sellerShops } from "@/server/sellerShops";

export const metadata = { title: "Analitika" };

/**
 * Analitika: kompaniya uchun — savdo, mijozlar, kategoriyalar, hafta kunlari, bajarish tezligi;
 * do'kon uchun — xarajatlar, yetkazib beruvchilar, kategoriyalar. Har ko'rsatkich oldingi teng davr bilan.
 */
export default async function AnalyticsPage({ searchParams }: { searchParams: Promise<{ period?: string; shop?: string }> }) {
  const user = await requireUser();
  const locale = await getLocale();
  const t = getDictionary(locale);
  const sp = await searchParams;
  const period = periodOf(sp.period);
  const a = t.analytics;

  const labelTrend = (points: TrendPoint[], monthly: boolean) =>
    points.map((p) =>
      monthly ? { ...p, label: formatMonth(p.day, locale, "short"), full: formatMonth(p.day, locale, "long") } : { ...p, label: formatDay(p.day, locale, "short"), full: formatDay(p.day, locale, "long") },
    );
  const sum = (n: number) => `${formatAmount(n)} ${t.common.sum}`;
  const versus = period === 365 ? a.vsPrevYear : fmt(a.vsPrev, { n: period });

  const header = (
    <>
      <PageTitle lead={user.role === "seller" ? a.leadSeller : a.leadBuyer}>{user.role === "seller" ? a.titleSeller : a.titleBuyer}</PageTitle>
      <PeriodSwitch period={period} t={t} />
    </>
  );

  if (user.role === "buyer") {
    const r = await buyerAnalytics(user.id, period);
    const avg = (x: { value: number; orders: number }) => (x.orders ? x.value / x.orders : 0);
    return (
      <section className="flex flex-col gap-5">
        <BuyerOrderTabs current="spending" t={t} />
        {header}
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <DeltaStat label={`${a.spend}, ${t.common.sum}`} value={formatAmount(r.current.value)} delta={change(r.current.value, r.previous.value)} upIsGood={false} versus={versus} />
          <DeltaStat label={a.orders} value={String(r.current.orders)} delta={change(r.current.orders, r.previous.orders)} versus={versus} />
          <DeltaStat label={`${a.avgOrder}, ${t.common.sum}`} value={formatAmount(avg(r.current))} delta={change(avg(r.current), avg(r.previous))} versus={versus} />
          <DeltaStat label={`${a.saved}, ${t.common.sum}`} value={formatAmount(r.saved)} delta={change(r.current.discount, r.previous.discount)} versus={versus} hint={a.savedHint} />
        </div>
        <Card>
          <DailySalesChart key={period} days={labelTrend(r.trend, r.monthly)} title={r.monthly ? a.spendMonthly : a.spendDaily} avgTemplate={r.monthly ? a.avgMonth : a.avgDay} />
        </Card>
        <div className="grid items-start gap-4 lg:grid-cols-2">
          <SideCard Icon={Store} title={a.bySupplier}>
            <BarList
              label={a.bySupplier}
              empty={a.empty}
              total={r.current.value}
              rows={r.suppliers.map((s) => ({ key: s.id, label: s.name, sub: fmt(a.ordersN, { n: s.orders }), value: s.value, display: formatAmount(s.value), href: `/suppliers/${s.id}` }))}
            />
          </SideCard>
          <SideCard Icon={Layers} title={a.byCategory}>
            <BarList label={a.byCategory} empty={a.empty} rows={r.categories.map((c) => ({ key: c.category, label: t.categories[c.category], value: c.value, display: formatAmount(c.value) }))} />
          </SideCard>
        </div>
        <SideCard Icon={CalendarRange} title={a.topBought}>
          <BarList
            label={a.topBought}
            empty={a.empty}
            total={r.current.value}
            rows={r.products.map((p) => ({ key: p.name, label: p.name, sub: `${formatAmount(p.quantity)} ${(t.units as Record<string, string>)[p.unit] ?? p.unit}`, value: p.value, display: formatAmount(p.value) }))}
          />
        </SideCard>
      </section>
    );
  }

  // Kompaniya: statistika — Standart va Premium tariflarda; do'konlar paneli (so'rovlar, shartlar, qarz) — hamma tarifda.
  const locked = !planHas(user.plan, "analytics");
  const shopId = sp.shop && /^[a-f0-9]{24}$/.test(sp.shop) ? sp.shop : null;
  const { since } = rangeFor(period);
  const [r, shops, products, top, options] = await Promise.all([
    locked ? null : sellerAnalytics(user.id, period),
    sellerShops(user, since),
    locked ? [] : listSellerProducts(user.id),
    locked ? [] : topSellingProducts(user.id, period, 6),
    announceProducts(user.id),
  ]);
  const closeHref = period === 30 ? "/analytics" : `/analytics?period=${period}`;
  const units = t.units as Record<string, string>;
  const shopsCard = (
    <aside className="glass-card flex flex-col gap-4 rounded-2xl p-5 lg:sticky lg:top-24 lg:col-start-2 lg:row-span-2 lg:row-start-1">
      <div className="flex items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 text-[16px] font-semibold">
          <Store size={18} aria-hidden />
          {t.shops.title}
        </h2>
        <div className="flex items-center gap-3">
          <AnnounceButton partners={shops.filter((x) => x.status === "active").length} products={options} />
          <Link href="/map" className="inline-flex items-center gap-1 text-[13px] font-semibold text-accent hover:underline">
            <MapPin size={14} aria-hidden />
            {t.shops.mapLink}
          </Link>
        </div>
      </div>
      <dl className="grid grid-cols-3 divide-x divide-line rounded-xl bg-surface-2/60 py-2.5 text-center">
        {(
          [
            [t.shops.kpiActive, String(shops.filter((x) => x.status === "active").length), ""],
            [t.shops.kpiRequests, String(shops.filter((x) => x.status === "incoming").length), shops.some((x) => x.status === "incoming") ? "text-accent" : ""],
            [t.shops.kpiDebt, formatAmount(shops.reduce((sum2, x) => sum2 + x.debt, 0)), shops.some((x) => x.debt > 0) ? "text-danger" : ""],
          ] as const
        ).map(([label, value, tone]) => (
          <div key={label} className="min-w-0 px-2">
            <dt className="truncate text-[11.5px] text-muted">{label}</dt>
            <dd className={clsx("mt-0.5 truncate text-[16px] font-bold tabular-nums", tone)}>{value}</dd>
          </div>
        ))}
      </dl>
      <ShopList rows={shops} period={period} selected={shopId} />
    </aside>
  );
  const panel = shopId && <ShopPanel user={user} shopId={shopId} row={shops.find((x) => x.id === shopId) ?? null} closeHref={closeHref} t={t} locale={locale} />;

  if (!r)
    return (
      <section className="flex flex-col gap-5">
        <PageTitle lead={a.leadSeller}>{a.titleSeller}</PageTitle>
        <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_380px]">
          <PlanLocked feature="analytics" t={t} />
          {shopsCard}
        </div>
        {panel}
      </section>
    );

  const avg = (x: { value: number; orders: number }) => (x.orders ? x.value / x.orders : 0);
  const rate = (part: number, all: number) => (all ? Math.round((part / all) * 100) : 0);
  const cancelRate = (x: typeof r.current) => rate(x.cancelled, x.orders + x.cancelled);
  const collected = (x: typeof r.current) => rate(x.paid, x.value);
  const maxWeek = Math.max(...r.weekdays.map((w) => w.value), 1);
  const best = r.weekdays.reduce((b, w) => (w.value > b.value ? w : b), r.weekdays[0]!);
  const duration = (h: number | null) => (h == null ? "—" : h < 48 ? fmt(a.hours, { n: Math.round(h) }) : fmt(a.days, { n: Math.round((h / 24) * 10) / 10 }));
  const low = products.filter((p) => p.stock < p.minOrder).sort((x, y) => x.stock - y.stock);

  return (
    <section className="flex flex-col gap-5">
      {header}
      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_380px]">
        <div className="flex min-w-0 flex-col gap-5 lg:col-start-1 lg:row-start-1">
          <div className="grid grid-cols-2 gap-3 xl:grid-cols-3">
            <DeltaStat label={`${a.revenue}, ${t.common.sum}`} value={formatAmount(r.current.value)} delta={change(r.current.value, r.previous.value)} versus={versus} />
            <DeltaStat label={`${a.received}, ${t.common.sum}`} value={formatAmount(r.current.paid)} delta={change(r.current.paid, r.previous.paid)} versus={versus} hint={fmt(a.collectedShare, { n: collected(r.current) })} />
            <DeltaStat label={`${a.debtPeriod}, ${t.common.sum}`} value={formatAmount(r.current.value - r.current.paid)} delta={change(r.current.value - r.current.paid, r.previous.value - r.previous.paid)} upIsGood={false} versus={versus} />
            <DeltaStat label={a.orders} value={String(r.current.orders)} delta={change(r.current.orders, r.previous.orders)} versus={versus} hint={fmt(a.cancelShare, { n: cancelRate(r.current) })} />
            <DeltaStat label={`${a.avgOrder}, ${t.common.sum}`} value={formatAmount(avg(r.current))} delta={change(avg(r.current), avg(r.previous))} versus={versus} />
            <DeltaStat label={a.activeClients} value={String(r.current.buyers)} delta={change(r.current.buyers, r.previous.buyers)} versus={versus} hint={fmt(a.newClients, { n: r.newClients })} />
          </div>

          <Card>
            <DailySalesChart key={period} days={labelTrend(r.trend, r.monthly)} title={r.monthly ? a.moneyMonthly : a.moneyDaily} avgTemplate={r.monthly ? a.avgMonth : undefined} split />
          </Card>
        </div>

        {shopsCard}

        <div className="flex min-w-0 flex-col gap-5 lg:col-start-1">
          <div className="grid items-start gap-4 md:grid-cols-2">
            <SideCard Icon={Gauge} title={a.speedTitle}>
              <dl className="grid grid-cols-2 gap-3">
                <div className="rounded-xl bg-surface-2/60 p-3">
                  <dt className="flex items-center gap-1.5 text-[12px] text-muted">
                    <Clock size={14} aria-hidden />
                    {a.toConfirm}
                  </dt>
                  <dd className="mt-1 text-[18px] font-bold tabular-nums">{duration(r.speed.confirmHours)}</dd>
                </div>
                <div className="rounded-xl bg-surface-2/60 p-3">
                  <dt className="flex items-center gap-1.5 text-[12px] text-muted">
                    <Truck size={14} aria-hidden />
                    {a.toDeliver}
                  </dt>
                  <dd className="mt-1 text-[18px] font-bold tabular-nums">{duration(r.speed.deliverHours)}</dd>
                </div>
              </dl>
              <p className="mt-3 text-[13px] text-muted">{a.speedHint}</p>
            </SideCard>
            <SideCard Icon={CalendarRange} title={a.byWeekday}>
              {r.current.orders === 0 ? (
                <p className="text-[13px] text-muted">{a.empty}</p>
              ) : (
                <>
                  <p className="-mt-1 mb-3 text-[13px] text-muted">{fmt(a.bestDay, { day: t.delivery.weekdaysLong[best.day - 1]! })}</p>
                  {/* 7 ta ustun: qiymat matni ustun ostida, ustiga olib borilsa — to'liq ma'lumot. */}
                  <ul className="grid h-36 grid-cols-7 items-end gap-2" aria-label={a.byWeekday}>
                    {r.weekdays.map((w) => (
                      <li key={w.day} className="group relative flex h-full flex-col items-center justify-end gap-1.5" title={`${t.delivery.weekdaysLong[w.day - 1]}: ${sum(w.value)} · ${fmt(a.ordersN, { n: w.orders })}`}>
                        <span className="text-[11px] font-semibold text-muted tabular-nums opacity-0 transition-opacity group-hover:opacity-100">{w.orders}</span>
                        <span
                          className={clsx("w-full max-w-6 rounded-t-[4px] transition-colors", w.day === best.day ? "bg-[var(--c-chart)]" : "bg-[var(--c-chart)]/45 group-hover:bg-[var(--c-chart)]/70")}
                          style={{ height: `${Math.max(3, (w.value / maxWeek) * 100)}%` }}
                        />
                        <span className={clsx("text-[12px]", w.day === best.day ? "font-semibold" : "text-muted")}>{t.weekdays[w.day - 1]}</span>
                        <span className="sr-only">
                          {sum(w.value)}, {fmt(a.ordersN, { n: w.orders })}
                        </span>
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </SideCard>
          </div>

          <div className="grid items-start gap-4 md:grid-cols-2">
            <SideCard Icon={TrendingUp} title={a.topSelling}>
              <TopProductsList items={top} t={t} empty={a.empty} />
            </SideCard>
            <SideCard Icon={PackageX} title={a.lowStock} action={<Link href="/products" className="text-[13px] font-semibold text-accent hover:underline">{a.all}</Link>}>
              {low.length === 0 ? (
                <p className="text-[13px] text-muted">{a.lowStockNone}</p>
              ) : (
                <ul className="-mx-2 flex flex-col">
                  {low.slice(0, 8).map((p) => (
                    <li key={p.id}>
                      <Link href={`/products/${p.id}/edit`} className="flex items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-[14px] hover:bg-accent-soft/60">
                        <span className="truncate">{p.name}</span>
                        <span className="shrink-0 text-[13px] font-semibold text-danger tabular-nums">
                          {p.stock} / {p.minOrder} {units[p.unit] ?? p.unit}
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </SideCard>
          </div>

          <div className="grid items-start gap-4 md:grid-cols-2">
            <SideCard Icon={Layers} title={a.byCategory}>
              <BarList label={a.byCategory} empty={a.empty} rows={r.categories.map((c) => ({ key: c.category, label: t.categories[c.category], sub: `${formatAmount(c.quantity)} ${a.units}`, value: c.value, display: formatAmount(c.value) }))} />
            </SideCard>
            <SideCard Icon={PackageX} title={a.unsoldTitle}>
              {r.unsold.length === 0 ? (
                <p className="text-[13px] text-muted">{a.unsoldNone}</p>
              ) : (
                <>
                  <p className="-mt-1 mb-3 text-[13px] text-muted">{a.unsoldHint}</p>
                  <ul className="flex flex-wrap gap-2">
                    {r.unsold.map((p) => (
                      <li key={p.id}>
                        <Link href={`/products/${p.id}/edit`} className="inline-flex items-center gap-1.5 rounded-full border border-line bg-[var(--c-glass-strong)] px-3 py-1.5 text-[13px] hover:border-accent/40 hover:text-accent">
                          {p.name}
                          <span className="text-[12px] text-muted tabular-nums">
                            · {p.stock} {units[p.unit] ?? p.unit}
                          </span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </SideCard>
          </div>
        </div>
      </div>
      {panel}
    </section>
  );
}

/** Davr tanlash: 7 / 30 / 90 kun / 12 oy — diagrammalar ustida bitta qatorda. */
function PeriodSwitch({ period, t }: { period: Period; t: Dictionary }) {
  return (
    <nav aria-label={t.analytics.period} className="flex flex-wrap gap-2">
      {PERIODS.map((p) => (
        <Link
          key={p}
          href={p === 30 ? "/analytics" : `/analytics?period=${p}`}
          aria-current={p === period ? "page" : undefined}
          className={clsx(
            "inline-flex h-9 items-center rounded-full border px-4 text-[13px] font-semibold transition-colors",
            p === period ? "border-accent bg-accent text-accent-fg shadow-[var(--c-glow)]" : "border-line bg-[var(--c-glass-strong)] hover:border-accent/40 hover:text-accent",
          )}
        >
          {p === 365 ? t.analytics.year : fmt(t.analytics.daysN, { n: p })}
        </Link>
      ))}
    </nav>
  );
}
