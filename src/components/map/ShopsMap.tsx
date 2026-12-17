"use client";

import "leaflet/dist/leaflet.css";
import clsx from "clsx";
import { BadgeCheck, ExternalLink, Handshake, Loader2, MapPin, MessageSquare, Navigation, Pencil, Phone, Plus, Search, Store, Trash2, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Avatar } from "@/components/ui/Avatar";
import { Button } from "@/components/ui/Button";
import { fmt, useI18n } from "@/i18n/client";
import { api } from "@/lib/apiClient";
import { REGION_BOUNDS, UZBEKISTAN } from "@/lib/regionBounds";
import { REGION_CODES, type RegionCode } from "@/lib/regions";
import type { ShopLeadView } from "@/lib/shopLeads";
import type { MapShop } from "@/server/shopsMap";
import { distance, type ExternalShop, type LatLng, type MapEngine } from "./engine";
import { RouteNavigator } from "./RouteNavigator";
import { ShopLeadForm, type LeadDraft } from "./ShopLeadForm";

type Selected = { type: "platform"; shop: MapShop } | { type: "external"; shop: ExternalShop } | { type: "own"; shop: ShopLeadView } | null;
type ExternalState = { state: "zoom" | "idle" | "loading" | "ready" | "error"; count: number };

const COLORS = { active: "#16a34a", incoming: "#d97706", outgoing: "#d97706", none: "#2563eb", own: "#7c3aed", external: "#64748b" } as const;
const OSM_MIN_ZOOM = 13;
const GOOGLE_MIN_ZOOM = 14;
const emptyDraft = (point: LatLng | null): LeadDraft => ({ name: "", kind: "general", phone: "", address: "", point });

/**
 * Kompaniya uchun do'konlar xaritasi — yangi mijozlarni topish (discovery o'chiq bo'lsa — faqat birinchi band):
 * - platformadagi do'konlar (hamkor / so'rov / yangi);
 * - kompaniyalar o'zi qo'shgan do'konlar (platforma bazasi — hammaga ko'rinadi);
 * - Google Maps do'konlari (kalit sozlangan bo'lsa, Google xaritasida) yoki OpenStreetMap do'konlari.
 */
export function ShopsMap({
  shops,
  total,
  companyLink,
  googleKey,
  yandexKey,
  discovery,
}: {
  shops: MapShop[];
  total: number;
  companyLink: string;
  googleKey: string | null;
  yandexKey: string | null;
  discovery: boolean;
}) {
  const { t, locale } = useI18n();
  const m = t.map;
  const router = useRouter();
  const box = useRef<HTMLDivElement>(null);
  const panel = useRef<HTMLElement>(null);
  const [kind, setKind] = useState<"yandex" | "google" | "osm">(yandexKey ? "yandex" : googleKey ? "google" : "osm");
  const [region, setRegion] = useState<RegionCode | "all">("all");
  const [routing, setRouting] = useState<{ stop: LatLng; title: string } | null>(null);
  const [engine, setEngine] = useState<MapEngine | null>(null);
  const [selected, setSelected] = useState<Selected>(null);
  const [show, setShow] = useState({ platform: true, own: true, external: true });
  const [statuses, setStatuses] = useState<Record<string, MapShop["status"]>>({});
  const [own, setOwn] = useState<ShopLeadView[]>([]);
  const [external, setExternal] = useState<ExternalShop[]>([]);
  const [ext, setExt] = useState<ExternalState>({ state: "zoom", count: 0 });
  const [zoom, setZoom] = useState(12);
  const [draft, setDraft] = useState<LeadDraft | null>(null);
  const [picking, setPicking] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const pickingRef = useRef(false);
  pickingRef.current = picking;
  const shopList = useMemo(() => shops.map((s) => ({ ...s, status: statuses[s.id] ?? s.status })), [shops, statuses]);

  // Xaritani yaratish: Google (kalit bo'lsa) yoki Leaflet. Google ishlamasa — Leaflet'ga qaytiladi.
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    let cancelled = false;
    let made: MapEngine | null = null;
    const fallback = () => {
      if (!cancelled) setKind("osm");
    };
    const create =
      kind === "yandex" && yandexKey
        ? import("./yandexEngine").then((y) => y.createYandexEngine(el, yandexKey, locale))
        : kind === "google" && googleKey
          ? import("./googleEngine").then((g) => g.createGoogleEngine(el, googleKey, locale, fallback))
          : import("./leafletEngine").then((l) => l.createLeafletEngine(el));
    create
      .then((e) => {
        if (cancelled) return e.destroy();
        made = e;
        // Avval butun O'zbekiston; viloyat tanlansa — o'sha hudud.
        e.fitBox(UZBEKISTAN);
        setZoom(e.zoom());
        setEngine(e);
      })
      .catch(fallback);
    return () => {
      cancelled = true;
      made?.destroy();
      setEngine(null);
      setExternal([]);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- xarita dvigatel turi o'zgarganda qayta yaratiladi
  }, [kind]);

  // Xarita surilganda: qo'shilgan do'konlar (bazadan) va OpenStreetMap do'konlari (bepul — avtomatik).
  useEffect(() => {
    if (!engine) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let abort: AbortController | null = null;
    const osmCache = new Map<string, ExternalShop[]>();
    const load = () => {
      clearTimeout(timer);
      timer = setTimeout(async () => {
        const z = engine.zoom();
        setZoom(z);
        const b = engine.bounds();
        abort?.abort();
        abort = new AbortController();
        const signal = abort.signal;
        // Yangi do'konlarni qidirish o'chiq bo'lsa — faqat platforma do'konlari (bazaga va tashqi manbalarga so'rov yo'q).
        if (!discovery) return;
        const q = new URLSearchParams({ s: b.s.toFixed(5), w: b.w.toFixed(5), n: b.n.toFixed(5), e: b.e.toFixed(5) });
        void fetch(`/api/v1/map/shops?${q}`, { signal, credentials: "same-origin" })
          .then((r) => r.json())
          .then((j: { ok: boolean; data?: ShopLeadView[] }) => {
            if (j.ok && j.data) setOwn(j.data);
          })
          .catch(() => undefined);
        if (engine.kind === "google") {
          setExt((x) => (z < GOOGLE_MIN_ZOOM ? { state: "zoom", count: x.count } : x.state === "zoom" ? { state: "idle", count: x.count } : x));
          return;
        }
        if (z < OSM_MIN_ZOOM) {
          setExternal([]);
          setExt({ state: "zoom", count: 0 });
          return;
        }
        const key = [b.s, b.w, b.n, b.e].map((n) => n.toFixed(2)).join(",");
        let list = osmCache.get(key);
        if (!list) {
          setExt((x) => ({ ...x, state: "loading" }));
          try {
            const { fetchOsmShops } = await import("./leafletEngine");
            list = await fetchOsmShops(b, signal);
            osmCache.set(key, list);
          } catch (error) {
            if ((error as Error).name !== "AbortError") setExt({ state: "error", count: 0 });
            return;
          }
        }
        setExternal(list);
        setExt({ state: "ready", count: list.length });
      }, 450);
    };
    engine.onMove(load);
    engine.onClick((p) => {
      if (!pickingRef.current) return;
      setPicking(false);
      setDraft((d) => (d ? { ...d, point: p } : d));
    });
    load();
    return () => {
      clearTimeout(timer);
      abort?.abort();
    };
  }, [engine, discovery]);

  // Belgilar.
  useEffect(() => {
    engine?.setMarkers(
      "platform",
      shopList.map((s) => ({ id: s.id, lat: s.lat, lng: s.lng, title: s.name, color: COLORS[s.status], shape: "pin", avatar: { name: s.name, logo: s.logo }, pulse: s.status === "incoming" })),
      (id) => {
        const shop = shopList.find((s) => s.id === id);
        if (shop) setSelected({ type: "platform", shop });
      },
    );
  }, [engine, shopList]);
  useEffect(() => {
    engine?.setMarkers(
      "own",
      own.map((s) => ({ id: s.id, lat: s.lat, lng: s.lng, title: s.name, color: COLORS.own, shape: "square" })),
      (id) => {
        const shop = own.find((s) => s.id === id);
        if (shop) setSelected({ type: "own", shop });
      },
    );
  }, [engine, own]);
  useEffect(() => {
    engine?.setMarkers(
      "external",
      external.map((s) => ({ id: s.id, lat: s.lat, lng: s.lng, title: s.name || m.unnamed, color: COLORS.external, shape: "dot" })),
      (id) => {
        const shop = external.find((s) => s.id === id);
        if (shop) setSelected({ type: "external", shop });
      },
    );
  }, [engine, external, m.unnamed]);
  useEffect(() => {
    if (!engine) return;
    engine.setVisible("platform", show.platform);
    engine.setVisible("own", show.own);
    engine.setVisible("external", show.external);
  }, [engine, show]);
  useEffect(() => {
    engine?.setDraft(draft?.point ?? null);
  }, [engine, draft?.point]);
  useEffect(() => {
    engine?.setPicking(picking);
  }, [engine, picking]);

  // Telefonda panel xaritaning ostida: joy tanlanganda yoki do'kon bosilganda — panelga, joy tanlashda — xaritaga suriladi.
  const narrow = () => typeof window !== "undefined" && window.matchMedia("(max-width: 1023px)").matches;
  useEffect(() => {
    if (narrow() && (selected || draft?.point || routing)) panel.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [selected, draft?.point, routing]);
  useEffect(() => {
    if (narrow() && picking) box.current?.scrollIntoView({ behavior: "smooth", block: "center" });
  }, [picking]);

  /** Google: xaritaning ko'rinib turgan qismidagi do'konlar (har bosishda bitta so'rov — tejamkor). */
  const searchGoogle = useCallback(async () => {
    if (!engine?.searchNearby) return;
    const center = engine.center();
    const b = engine.bounds();
    const radius = Math.round(Math.min(50_000, Math.max(100, distance(center, { lat: b.n, lng: b.e }))));
    setExt((x) => ({ ...x, state: "loading" }));
    try {
      const found = await engine.searchNearby(center, radius);
      setExternal((prev) => {
        const byId = new Map(prev.map((s) => [s.id, s]));
        for (const s of found) byId.set(s.id, s);
        return [...byId.values()];
      });
      setExt({ state: "ready", count: found.length });
      setShow((v) => ({ ...v, external: true }));
    } catch {
      setExt({ state: "error", count: 0 });
    }
  }, [engine]);

  function startAdd() {
    setSelected(null);
    setNotice(null);
    setDraft(emptyDraft(null));
    setPicking(true);
  }

  function locate() {
    if (!navigator.geolocation) {
      setNotice(m.errGeo);
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const p = { lat: pos.coords.latitude, lng: pos.coords.longitude };
        setPicking(false);
        setDraft((d) => (d ? { ...d, point: p } : d));
        engine?.panTo(p, 17);
      },
      () => setNotice(m.errGeo),
      { enableHighAccuracy: true, timeout: 10_000 },
    );
  }

  function saved(lead: ShopLeadView, created: boolean) {
    setOwn((list) => [lead, ...list.filter((s) => s.id !== lead.id)]);
    setDraft(null);
    setPicking(false);
    setShow((v) => ({ ...v, own: true }));
    setSelected({ type: "own", shop: lead });
    setNotice(created ? m.added : null);
  }

  async function remove(lead: ShopLeadView) {
    if (!window.confirm(m.confirmDelete)) return;
    setBusy("delete");
    const res = await api(`/api/v1/map/shops/${lead.id}`, { method: "DELETE" });
    setBusy(null);
    if (!res.ok) return;
    setOwn((list) => list.filter((s) => s.id !== lead.id));
    setSelected(null);
  }

  async function invite(shop: MapShop) {
    setBusy("invite");
    const res = await api<{ status: "active" | "pending" }>("/api/v1/partnerships", { body: { partnerId: shop.id } });
    setBusy(null);
    if (!res.ok) return;
    const status = res.data.status === "active" ? "active" : "outgoing";
    setStatuses((v) => ({ ...v, [shop.id]: status }));
    setSelected({ type: "platform", shop: { ...shop, status } });
  }

  async function chat(shop: MapShop) {
    setBusy("chat");
    const res = await api<{ id: string }>("/api/v1/chats", { body: { partnerId: shop.id } });
    setBusy(null);
    if (res.ok) router.push(`/chat?c=${res.data.id}`);
  }

  const regionCounts = useMemo(() => {
    const c = new Map<RegionCode, number>();
    for (const s of shopList) c.set(s.region, (c.get(s.region) ?? 0) + 1);
    return c;
  }, [shopList]);
  // Do'konlari ko'p viloyatlar oldinda, keyin qolganlari (ro'yxat tartibida).
  const regionOrder = useMemo(() => [...REGION_CODES].sort((a, b) => (regionCounts.get(b) ?? 0) - (regionCounts.get(a) ?? 0)), [regionCounts]);
  function pickRegion(code: RegionCode | "all") {
    setRegion(code);
    engine?.fitBox(code === "all" ? UZBEKISTAN : REGION_BOUNDS[code]);
  }
  /** Yo'l ko'rsatish: Yandex xaritasida — saytning o'zida; boshqa xaritada — Yandex Xaritalar havolasi. */
  const directions = (p: LatLng, title: string) =>
    engine?.route ? (
      <Button type="button" variant="secondary" onClick={() => setRouting({ stop: p, title })}>
        <Navigation size={16} aria-hidden />
        {t.route.show}
      </Button>
    ) : (
      <ExtLink href={`https://yandex.uz/maps/?rtext=~${p.lat},${p.lng}&rtt=auto`}>{t.route.openYandex}</ExtLink>
    );

  const kinds = m.kinds as Record<string, string>;
  const kindLabel = (k: string) => kinds[k] ?? m.kinds.other;
  const statusLabel = { active: m.statusActive, incoming: m.statusIncoming, outgoing: m.statusOutgoing, none: m.statusNone } as const;
  const google = engine?.kind === "google";
  const extNote = google
    ? ext.state === "zoom"
      ? m.googleZoom
      : ext.state === "loading"
        ? m.googleLoading
        : ext.state === "error"
          ? m.googleError
          : ext.state === "ready"
            ? fmt(m.googleCount, { n: ext.count })
            : ""
    : ext.state === "zoom"
      ? m.osmZoom
      : ext.state === "loading"
        ? m.osmLoading
        : ext.state === "error"
          ? m.osmError
          : fmt(m.osmCount, { n: ext.count });

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
      <div className="flex min-w-0 flex-col gap-3">
        {discovery && (
          <div className="flex flex-wrap items-center gap-2 text-[13px]">
            <Toggle on={show.platform} onClick={() => setShow((v) => ({ ...v, platform: !v.platform }))} color={COLORS.none}>
              {fmt(m.layerPlatform, { n: shops.length })}
            </Toggle>
            <Toggle on={show.own} onClick={() => setShow((v) => ({ ...v, own: !v.own }))} color={COLORS.own}>
              {fmt(m.layerOwn, { n: own.length })}
            </Toggle>
            <Toggle on={show.external} onClick={() => setShow((v) => ({ ...v, external: !v.external }))} color={COLORS.external}>
              {google ? m.layerGoogle : m.layerOsm}
            </Toggle>
          </div>
        )}

        {discovery && (
          <div className="flex min-h-8 flex-wrap items-center gap-2 text-[13px]">
            {google && (
              <button
                type="button"
                onClick={searchGoogle}
                disabled={zoom < GOOGLE_MIN_ZOOM || ext.state === "loading"}
                className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-full border border-accent/40 bg-surface px-3 font-semibold text-accent hover:bg-accent-soft disabled:cursor-not-allowed disabled:border-line disabled:text-muted"
              >
                {ext.state === "loading" ? <Loader2 size={14} className="animate-spin" aria-hidden /> : <Search size={14} aria-hidden />}
                {m.googleSearch}
              </button>
            )}
            <span className={clsx("flex items-center gap-1.5", ext.state === "error" ? "text-danger" : "text-muted")}>
              {!google && ext.state === "loading" && <Loader2 size={14} className="animate-spin" aria-hidden />}
              {extNote}
            </span>
            <button
              type="button"
              onClick={startAdd}
              className="ml-auto inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-full bg-accent px-3 font-semibold text-accent-fg shadow-[var(--c-glow)] hover:opacity-90"
            >
              <Plus size={15} aria-hidden />
              {m.add}
            </button>
          </div>
        )}

        <nav aria-label={m.regionsLabel} className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1 [scrollbar-width:thin]">
          {(["all", ...regionOrder] as const).map((code) => {
            const n = code === "all" ? shopList.length : (regionCounts.get(code) ?? 0);
            const active = region === code;
            return (
              <button
                key={code}
                type="button"
                onClick={() => pickRegion(code)}
                aria-pressed={active}
                className={clsx(
                  "inline-flex h-9 shrink-0 cursor-pointer items-center gap-2 rounded-full border px-3.5 text-[13px] font-semibold transition-all duration-200",
                  active
                    ? "border-transparent bg-gradient-to-r from-blue-600 via-indigo-500 to-sky-500 text-white shadow-[var(--c-glow)]"
                    : n
                      ? "border-line bg-[var(--c-glass-strong)] hover:-translate-y-0.5 hover:border-accent/40 hover:text-accent"
                      : "border-line/60 bg-[var(--c-glass-strong)] text-muted hover:text-text",
                )}
              >
                {code === "all" ? m.allRegions : t.regions[code]}
                <span className={clsx("min-w-5 rounded-full px-1.5 text-center text-[11px] tabular-nums", active ? "bg-white/20" : n ? "bg-accent-soft text-accent" : "bg-surface-2")}>{n}</span>
              </button>
            );
          })}
        </nav>
        {region !== "all" && !regionCounts.get(region) && <p className="text-[13px] text-muted">{m.regionEmpty}</p>}

        <div className="relative">
          <div ref={box} data-map-root role="region" aria-label={m.title} className="relative z-0 h-[min(70dvh,640px)] min-h-[380px] overflow-hidden rounded-2xl border border-line" />
          {picking && (
            <div className="pointer-events-none absolute inset-x-0 top-3 z-10 flex justify-center px-3">
              <span className="pointer-events-auto inline-flex items-center gap-2 rounded-full bg-text px-4 py-2 text-[13px] font-semibold text-surface shadow-[var(--c-shadow-lg)]">
                <MapPin size={15} aria-hidden />
                {m.addPick}
                <button type="button" onClick={() => setPicking(false)} aria-label={t.common.cancel} className="-mr-1 flex size-6 cursor-pointer items-center justify-center rounded-full hover:bg-surface/20">
                  <X size={14} aria-hidden />
                </button>
              </span>
            </div>
          )}
        </div>

        <div className="flex flex-wrap gap-x-4 gap-y-1 text-[12px] text-muted">
          <Legend color={COLORS.active}>{m.statusActive}</Legend>
          <Legend color={COLORS.incoming}>{m.statusPending}</Legend>
          <Legend color={COLORS.none}>{m.statusNone}</Legend>
          {discovery && (
            <>
              <Legend color={COLORS.own}>{m.legendOwn}</Legend>
              <Legend color={COLORS.external} round>
                {google ? m.legendGoogle : m.legendOsm}
              </Legend>
            </>
          )}
          <span>{fmt(m.noLocation, { n: Math.max(0, total - shops.length) })}</span>
        </div>
        {google && <p className="text-[12px] text-muted">{m.googleNote}</p>}
      </div>

      <aside ref={panel} className="glass-card flex scroll-mt-20 flex-col gap-3 self-start rounded-2xl p-5 lg:sticky lg:top-24" aria-live="polite">
        {notice && !draft && !routing && <p className="rounded-xl bg-success-soft px-3 py-2 text-[13px] font-medium text-success">{notice}</p>}
        {routing && engine ? (
          <RouteNavigator key={`${routing.stop.lat},${routing.stop.lng}`} engine={engine} stops={[routing.stop]} title={routing.title} onClose={() => setRouting(null)} />
        ) : draft ? (
          <>
            {notice && <p className="text-[12px] text-danger">{notice}</p>}
            <ShopLeadForm
              draft={draft}
              picking={picking}
              onChange={setDraft}
              onPick={() => setPicking(true)}
              onLocate={locate}
              onSaved={saved}
              onCancel={() => {
                setDraft(null);
                setPicking(false);
                setNotice(null);
              }}
            />
          </>
        ) : !selected ? (
          <div className="flex flex-col items-center gap-2 py-6 text-center">
            <MapPin size={28} className="text-accent" aria-hidden />
            <p className="font-semibold">{m.pickTitle}</p>
            <p className="text-[13px] text-muted">{m.pickText}</p>
          </div>
        ) : (
          <>
            <div className="flex items-start gap-3">
              {selected.type === "platform" ? (
                <Avatar name={selected.shop.name} src={selected.shop.logo} size="md" />
              ) : (
                <span className={clsx("flex size-10 shrink-0 items-center justify-center rounded-xl", selected.type === "own" ? "bg-[#7c3aed]/10 text-[#7c3aed]" : "bg-surface-2 text-muted")}>
                  <Store size={18} aria-hidden />
                </span>
              )}
              <div className="min-w-0 flex-1">
                <p className="flex items-center gap-1 font-semibold">
                  <span className="truncate">{selected.shop.name || m.unnamed}</span>
                  {selected.type === "platform" && selected.shop.verified && <BadgeCheck size={15} className="shrink-0 text-accent" aria-label={t.catalog.verified} />}
                </p>
                <p className="text-[13px] text-muted">
                  {selected.type === "platform"
                    ? `${t.regions[selected.shop.region]} · ${statusLabel[selected.shop.status]}`
                    : selected.type === "own"
                      ? `${kindLabel(selected.shop.kind)} · ${selected.shop.mine ? m.sourceMine : m.sourceOwn}`
                      : `${selected.shop.source === "osm" ? kindLabel(selected.shop.kind) : selected.shop.kind || m.kinds.other} · ${selected.shop.source === "google" ? "Google Maps" : "OpenStreetMap"}`}
                </p>
              </div>
              <button type="button" onClick={() => setSelected(null)} aria-label={t.common.close} className="flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-lg text-muted hover:bg-surface-2">
                <X size={16} aria-hidden />
              </button>
            </div>

            {selected.type === "platform" ? (
              <>
                {selected.shop.address && <p className="text-[13px]">{selected.shop.address}</p>}
                <div className="flex flex-col gap-2">
                  {selected.shop.status === "active" ? (
                    <Link href={`/analytics?shop=${selected.shop.id}`} className="btn-primary inline-flex h-10 items-center justify-center gap-2 rounded-xl text-[14px] font-semibold">
                      <Handshake size={16} aria-hidden />
                      {m.openClient}
                    </Link>
                  ) : selected.shop.status === "outgoing" ? (
                    <p className="rounded-xl bg-surface-2/70 px-3 py-2 text-[13px] text-muted">{m.requestSent}</p>
                  ) : (
                    <Button type="button" loading={busy === "invite"} disabled={busy !== null} onClick={() => invite(selected.shop)}>
                      <Handshake size={16} aria-hidden />
                      {selected.shop.status === "incoming" ? m.accept : m.invite}
                    </Button>
                  )}
                  <Button type="button" variant="secondary" loading={busy === "chat"} disabled={busy !== null} onClick={() => chat(selected.shop)}>
                    <MessageSquare size={16} aria-hidden />
                    {t.chat.write}
                  </Button>
                  {directions(selected.shop, selected.shop.name)}
                </div>
              </>
            ) : (
              <>
                <ShopFacts address={selected.shop.address} phone={selected.shop.phone} hours={selected.type === "external" ? selected.shop.hours : ""} />
                <p className="text-[13px] text-muted">{m.osmHint}</p>
                <div className="flex flex-col gap-2">
                  {selected.type === "external" && selected.shop.url ? (
                    <ExtLink href={selected.shop.url}>{m.googleOpen}</ExtLink>
                  ) : (
                    <>
                      <ExtLink href={`https://yandex.uz/maps/?pt=${selected.shop.lng},${selected.shop.lat}&z=18&l=map`}>{m.openYandex}</ExtLink>
                      <ExtLink href={`https://www.google.com/maps/search/?api=1&query=${selected.shop.lat},${selected.shop.lng}`}>{m.openGoogle}</ExtLink>
                    </>
                  )}
                  {directions(selected.shop, selected.shop.name || m.unnamed)}
                  <CopyInvite link={companyLink} label={m.copyInvite} done={m.copied} />
                  {selected.type === "own" && selected.shop.mine && (
                    <div className="flex gap-2 border-t border-line pt-3">
                      <Button
                        type="button"
                        variant="secondary"
                        className="flex-1"
                        onClick={() => {
                          const s = selected.shop;
                          setNotice(null);
                          setSelected(null);
                          setDraft({ id: s.id, name: s.name, kind: s.kind, phone: s.phone, address: s.address, point: { lat: s.lat, lng: s.lng } });
                        }}
                      >
                        <Pencil size={15} aria-hidden />
                        {m.edit}
                      </Button>
                      <Button type="button" variant="secondary" loading={busy === "delete"} onClick={() => remove(selected.shop)} className="text-danger">
                        <Trash2 size={15} aria-hidden />
                        {m.delete}
                      </Button>
                    </div>
                  )}
                </div>
              </>
            )}
          </>
        )}
      </aside>
    </div>
  );
}

function ShopFacts({ address, phone, hours }: { address: string; phone: string; hours: string }) {
  if (!address && !phone && !hours) return null;
  return (
    <ul className="flex flex-col gap-1 text-[13px]">
      {address && <li>{address}</li>}
      {phone && (
        <li>
          <a href={`tel:${phone.replace(/[^+\d]/g, "")}`} className="inline-flex items-center gap-1 font-semibold text-accent hover:underline">
            <Phone size={13} aria-hidden />
            {phone}
          </a>
        </li>
      )}
      {hours && <li className="text-muted">{hours}</li>}
    </ul>
  );
}

function ExtLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <a href={href} target="_blank" rel="noreferrer" className="inline-flex h-10 items-center justify-center gap-2 rounded-xl border border-line px-3 text-center text-[14px] font-semibold hover:border-accent/40 hover:text-accent">
      <ExternalLink size={15} className="shrink-0" aria-hidden />
      {children}
    </a>
  );
}

function Toggle({ on, onClick, color, children }: { on: boolean; onClick: () => void; color: string; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={on}
      className={clsx("inline-flex h-8 cursor-pointer items-center gap-2 rounded-full border px-3 font-medium transition-colors", on ? "border-accent/40 bg-accent-soft text-text" : "border-line bg-surface text-muted")}
    >
      <span className="size-2.5 rounded-full" style={{ background: on ? color : "transparent", boxShadow: `inset 0 0 0 2px ${color}` }} aria-hidden />
      {children}
    </button>
  );
}

function Legend({ color, round = false, children }: { color: string; round?: boolean; children: React.ReactNode }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span className={clsx("size-2.5", round ? "rounded-full" : "rounded-sm")} style={{ background: color }} aria-hidden />
      {children}
    </span>
  );
}

/** Do'konni platformaga taklif qilish: kompaniya sahifasi havolasini nusxalash (WhatsApp/Telegram orqali yuborish uchun). */
function CopyInvite({ link, label, done }: { link: string; label: string; done: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      onClick={async () => {
        await navigator.clipboard?.writeText(`${window.location.origin}${link}`).catch(() => undefined);
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
      }}
      className="inline-flex h-10 cursor-pointer items-center justify-center gap-2 rounded-xl text-[14px] font-semibold text-accent hover:bg-accent-soft/60"
    >
      {copied ? done : label}
    </button>
  );
}
