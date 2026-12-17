"use client";

import "leaflet/dist/leaflet.css";
import clsx from "clsx";
import { ExternalLink, MapPinOff, Navigation, Phone, Route } from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { fmt, useI18n } from "@/i18n/client";
import { formatAmount } from "@/lib/catalog";
import { formatPhone } from "@/lib/phone";
import { googleRouteUrl, orderRoute, routeKm, yandexRouteUrl } from "@/lib/route";
import type { DeliveryStop } from "@/server/deliveries";
import type { MapEngine } from "./engine";
import { RouteNavigator } from "./RouteNavigator";

type Tab = "all" | "today" | "tomorrow" | "noDay";
const STATUS_COLOR: Record<string, string> = { new: "#2563eb", confirmed: "#16a34a", shipped: "#d97706" };

/** Kompaniya: yetkazilishi kerak bo'lgan buyurtmalar xaritada — kun bo'yicha, taxminiy yo'nalish tartibi bilan. */
export function DeliveriesMap({ stops, today, tomorrow, yandexKey }: { stops: DeliveryStop[]; today: string; tomorrow: string; yandexKey: string | null }) {
  const { t, locale } = useI18n();
  const d = t.deliveries;
  const box = useRef<HTMLDivElement>(null);
  const [engine, setEngine] = useState<MapEngine | null>(null);
  const [tab, setTab] = useState<Tab>(stops.some((s) => s.day === today) ? "today" : "all");
  const [active, setActive] = useState<string | null>(null);
  const [navigating, setNavigating] = useState(false);

  const counts = {
    all: stops.length,
    today: stops.filter((s) => s.day === today).length,
    tomorrow: stops.filter((s) => s.day === tomorrow).length,
    noDay: stops.filter((s) => !s.day).length,
  };
  const shown = useMemo(() => stops.filter((s) => (tab === "all" ? true : tab === "today" ? s.day === today : tab === "tomorrow" ? s.day === tomorrow : !s.day)), [stops, tab, today, tomorrow]);
  const located = useMemo(() => shown.filter((s): s is DeliveryStop & { lat: number; lng: number } => s.lat != null && s.lng != null), [shown]);
  const route = useMemo(() => orderRoute(located).map((i) => located[i]!), [located]);
  const missing = useMemo(() => shown.filter((s) => s.lat == null || s.lng == null), [shown]);
  const km = routeKm(route);

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    let made: MapEngine | null = null;
    let cancelled = false;
    // Yandex (kalit bo'lsa; marshrut saytning o'zida), ishlamasa yoki kalit yo'q bo'lsa — OpenStreetMap.
    const leaflet = () => import("./leafletEngine").then(({ createLeafletEngine }) => createLeafletEngine(el));
    const create = yandexKey ? import("./yandexEngine").then(({ createYandexEngine }) => createYandexEngine(el, yandexKey, locale)).catch(leaflet) : leaflet();
    void create.then((e) => {
      if (cancelled) return e.destroy();
      made = e;
      setEngine(e);
    });
    return () => {
      cancelled = true;
      made?.destroy();
    };
  }, [yandexKey, locale]);

  useEffect(() => {
    if (!engine) return;
    engine.setMarkers(
      "platform",
      route.map((s, i) => ({ id: s.id, lat: s.lat, lng: s.lng, title: `${i + 1}. №${s.number} · ${s.shop}`, color: STATUS_COLOR[s.status] ?? "#2563eb", shape: "pin", label: String(i + 1) })),
      (id) => {
        setActive(id);
        document.getElementById(`stop-${id}`)?.scrollIntoView({ behavior: "smooth", block: "nearest" });
      },
    );
    engine.fit(route, 15);
  }, [engine, route]);

  const status = t.orderStatus as Record<string, string>;
  const regions = t.regions as Record<string, string>;
  const tabs: [Tab, string][] = [
    ["today", d.today],
    ["tomorrow", d.tomorrow],
    ["noDay", d.noDay],
    ["all", d.all],
  ];

  return (
    <div className="flex flex-col gap-4">
      <nav aria-label={d.title} className="flex flex-wrap gap-2">
        {tabs.map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setTab(key)}
            aria-pressed={tab === key}
            className={clsx(
              "inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-full border px-4 text-[13px] font-semibold transition-colors",
              tab === key ? "border-accent bg-accent text-accent-fg" : "border-line bg-[var(--c-glass-strong)] hover:border-accent/40 hover:text-accent",
            )}
          >
            {label}
            <span className={clsx("tabular-nums", tab === key ? "opacity-80" : "text-muted")}>{counts[key]}</span>
          </button>
        ))}
      </nav>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_380px]">
        <div className="flex min-w-0 flex-col gap-3">
          <div ref={box} data-map-root role="region" aria-label={d.title} className="relative z-0 h-[min(65dvh,600px)] min-h-[340px] overflow-hidden rounded-2xl border border-line" />
          {route.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 text-[13px]">
              <span className="inline-flex items-center gap-1.5 font-semibold">
                <Route size={15} className="text-accent" aria-hidden />
                {route.length > 1 ? fmt(d.routeKm, { km: km.toFixed(1), n: route.length }) : fmt(d.stops, { n: route.length })}
              </span>
              {engine?.route ? (
                <button
                  type="button"
                  onClick={() => setNavigating(true)}
                  className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-full bg-gradient-to-r from-blue-600 via-indigo-500 to-sky-500 px-4 font-semibold text-white shadow-[var(--c-glow)] transition-transform hover:-translate-y-0.5"
                >
                  <Navigation size={14} aria-hidden />
                  {t.route.deliveries}
                </button>
              ) : (
                <>
                  <a href={googleRouteUrl(route)} target="_blank" rel="noreferrer" className="inline-flex h-8 items-center gap-1.5 rounded-full border border-line px-3 font-semibold hover:border-accent/40 hover:text-accent">
                    <ExternalLink size={13} aria-hidden />
                    {d.openGoogle}
                  </a>
                  <a href={yandexRouteUrl(route)} target="_blank" rel="noreferrer" className="inline-flex h-8 items-center gap-1.5 rounded-full border border-line px-3 font-semibold hover:border-accent/40 hover:text-accent">
                    <ExternalLink size={13} aria-hidden />
                    {d.openYandex}
                  </a>
                </>
              )}
            </div>
          )}
          <p className="text-[12px] text-muted">{route.length > 10 && !engine?.route ? `${d.routeHint} ${d.googleLimit}` : d.routeHint}</p>
        </div>

        <aside className="glass-card flex flex-col gap-3 self-start rounded-2xl p-4 lg:sticky lg:top-24">
          {navigating && engine ? (
            <RouteNavigator engine={engine} stops={route.slice(0, 20)} title={fmt(t.route.deliveriesTitle, { n: Math.min(route.length, 20) })} onClose={() => setNavigating(false)} />
          ) : shown.length === 0 ? (
            <p className="py-6 text-center text-[14px] text-muted">{d.empty}</p>
          ) : (
            <>
              <ol className="-mx-1 flex max-h-[60dvh] flex-col gap-1 overflow-y-auto">
                {route.map((s, i) => (
                  <li
                    key={s.id}
                    id={`stop-${s.id}`}
                    onClick={() => {
                      setActive(s.id);
                      engine?.panTo(s, 16);
                    }}
                    className={clsx("flex cursor-pointer gap-3 rounded-xl px-2 py-2 transition-colors hover:bg-accent-soft/60", active === s.id && "bg-accent-soft")}
                  >
                    <button
                      type="button"
                      aria-label={d.showOnMap}
                      className="flex size-7 shrink-0 cursor-pointer items-center justify-center rounded-full text-[12px] font-bold text-white"
                      style={{ background: STATUS_COLOR[s.status] ?? "#2563eb" }}
                    >
                      {i + 1}
                    </button>
                    <Stop stop={s} status={status[s.status] ?? s.status} region={regions[s.region] ?? ""} />
                  </li>
                ))}
              </ol>
              {missing.length > 0 && (
                <div className="flex flex-col gap-1 border-t border-line pt-3">
                  <p className="flex items-center gap-1.5 text-[13px] font-semibold">
                    <MapPinOff size={14} className="text-muted" aria-hidden />
                    {fmt(d.noLocation, { n: missing.length })}
                  </p>
                  <p className="text-[12px] text-muted">{d.noLocationHint}</p>
                  <ul className="-mx-1 flex flex-col gap-1">
                    {missing.map((s) => (
                      <li key={s.id} className="flex gap-3 rounded-xl px-2 py-2">
                        <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-surface-2 text-muted">
                          <MapPinOff size={13} aria-hidden />
                        </span>
                        <Stop stop={s} status={status[s.status] ?? s.status} region={regions[s.region] ?? ""} />
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </>
          )}
        </aside>
      </div>
    </div>
  );
}

function Stop({ stop, status, region }: { stop: DeliveryStop; status: string; region: string }) {
  const { t } = useI18n();
  const d = t.deliveries;
  return (
    <span className="flex min-w-0 flex-1 flex-col gap-0.5 text-[13px]">
      <span className="flex items-center justify-between gap-2">
        <b className="truncate">
          №{stop.number} · {stop.shop}
        </b>
        <span className="shrink-0 font-semibold tabular-nums">{formatAmount(stop.total)}</span>
      </span>
      <span className="truncate text-muted">{[region, stop.address].filter(Boolean).join(", ")}</span>
      <span className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[12px]">
        <span className="text-muted">
          {status} · {stop.day ? fmt(d.dayLabel, { date: stop.day.split("-").reverse().join(".") }) : d.noDayShort}
        </span>
        {stop.phone && (
          <a href={`tel:${stop.phone}`} onClick={(e) => e.stopPropagation()} className="inline-flex items-center gap-1 font-semibold text-accent hover:underline">
            <Phone size={12} aria-hidden />
            {formatPhone(stop.phone)}
          </a>
        )}
        <Link href={`/orders/${stop.id}`} onClick={(e) => e.stopPropagation()} className="font-semibold text-accent hover:underline">
          {d.openOrder}
        </Link>
      </span>
    </span>
  );
}
