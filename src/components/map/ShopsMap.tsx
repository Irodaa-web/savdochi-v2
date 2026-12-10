"use client";

import "leaflet/dist/leaflet.css";
import type * as Leaflet from "leaflet";
import clsx from "clsx";
import { BadgeCheck, ExternalLink, Handshake, Loader2, MapPin, MessageSquare, Phone, Store, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { Avatar } from "@/components/ui/Avatar";
import { Button } from "@/components/ui/Button";
import { fmt, useI18n } from "@/i18n/client";
import { api } from "@/lib/apiClient";
import type { MapShop } from "@/server/shopsMap";

/** OpenStreetMap'dagi do'kon (Overpass API) — platformada ro'yxatdan o'tmagan bo'lishi mumkin. */
type OsmShop = { id: string; name: string; kind: string; lat: number; lng: number; address: string; phone: string; hours: string };
type Selected = { type: "platform"; shop: MapShop } | { type: "osm"; shop: OsmShop } | null;

const OVERPASS = "https://overpass-api.de/api/interpreter";
/** Ulgurji savdo uchun qiziq do'kon turlari (OpenStreetMap "shop" teglari). */
export const OSM_KINDS = ["supermarket", "convenience", "general", "grocery", "greengrocer", "kiosk", "beverages", "butcher", "bakery", "dairy", "variety_store", "wholesale", "chemist", "hardware"] as const;
/** OpenStreetMap do'konlari shu masshtabdan boshlab yuklanadi (aks holda so'rov juda katta bo'ladi). */
const OSM_MIN_ZOOM = 13;
const TASHKENT: [number, number] = [41.3111, 69.2797];
const COLORS: Record<MapShop["status"] | "osm", string> = { active: "#16a34a", incoming: "#d97706", outgoing: "#d97706", none: "#2563eb", osm: "#64748b" };

function pin(color: string, size = 26): Leaflet.DivIconOptions {
  return {
    className: "",
    iconSize: [size, size],
    iconAnchor: [size / 2, size],
    html: `<span style="display:block;width:${size}px;height:${size}px;border-radius:50% 50% 50% 0;transform:rotate(-45deg);background:${color};border:2px solid #fff;box-shadow:0 2px 6px rgba(15,23,42,.35)"></span>`,
  };
}

function dot(color: string): Leaflet.DivIconOptions {
  return { className: "", iconSize: [12, 12], iconAnchor: [6, 6], html: `<span style="display:block;width:12px;height:12px;border-radius:50%;background:${color};border:2px solid #fff;box-shadow:0 1px 3px rgba(15,23,42,.4)"></span>` };
}

/** Overpass so'rovi: xaritaning ko'rinib turgan qismidagi do'konlar (ko'pi bilan 400 ta). */
function overpassQuery(b: Leaflet.LatLngBounds): string {
  const box = `${b.getSouth().toFixed(4)},${b.getWest().toFixed(4)},${b.getNorth().toFixed(4)},${b.getEast().toFixed(4)}`;
  const re = `^(${OSM_KINDS.join("|")})$`;
  return `[out:json][timeout:25];(node["shop"~"${re}"](${box});way["shop"~"${re}"](${box}););out center 400;`;
}

type OverpassElement = { type: string; id: number; lat?: number; lon?: number; center?: { lat: number; lon: number }; tags?: Record<string, string> };

export function parseOverpass(json: { elements?: OverpassElement[] }): OsmShop[] {
  return (json.elements ?? []).flatMap((e) => {
    const lat = e.lat ?? e.center?.lat;
    const lng = e.lon ?? e.center?.lon;
    const tags = e.tags ?? {};
    if (lat == null || lng == null) return [];
    const address = [tags["addr:street"], tags["addr:housenumber"]].filter(Boolean).join(" ");
    return [{ id: `${e.type}/${e.id}`, name: tags.name ?? tags["name:uz"] ?? tags["name:ru"] ?? "", kind: tags.shop ?? "", lat, lng, address, phone: tags.phone ?? tags["contact:phone"] ?? "", hours: tags.opening_hours ?? "" }];
  });
}

/**
 * Kompaniya uchun do'konlar xaritasi: platformadagi do'konlar (hamkor / so'rov / yangi) va
 * OpenStreetMap'dagi O'zbekiston do'konlari — yangi mijozlarni topish uchun. Xarita: Leaflet + OpenStreetMap.
 */
export function ShopsMap({ shops, total, companyLink }: { shops: MapShop[]; total: number; companyLink: string }) {
  const { t } = useI18n();
  const m = t.map;
  const router = useRouter();
  const box = useRef<HTMLDivElement>(null);
  const mapRef = useRef<Leaflet.Map | null>(null);
  const platformLayer = useRef<Leaflet.LayerGroup | null>(null);
  const osmLayer = useRef<Leaflet.LayerGroup | null>(null);
  const [selected, setSelected] = useState<Selected>(null);
  const [showPlatform, setShowPlatform] = useState(true);
  const [showOsm, setShowOsm] = useState(true);
  const [osm, setOsm] = useState<{ state: "zoom" | "loading" | "ready" | "error"; count: number }>({ state: "zoom", count: 0 });
  const [statuses, setStatuses] = useState<Record<string, MapShop["status"]>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const shopList = useMemo(() => shops.map((s) => ({ ...s, status: statuses[s.id] ?? s.status })), [shops, statuses]);

  // Xaritani yaratish (bir marta): Leaflet faqat brauzerda yuklanadi.
  useEffect(() => {
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let abort: AbortController | null = null;
    const cache = new Map<string, OsmShop[]>();
    void import("leaflet").then((L) => {
      if (cancelled || !box.current || mapRef.current) return;
      const map = L.map(box.current, { zoomControl: true, attributionControl: true }).setView(TASHKENT, 12);
      L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 19, attribution: "© OpenStreetMap" }).addTo(map);
      mapRef.current = map;
      platformLayer.current = L.layerGroup().addTo(map);
      osmLayer.current = L.layerGroup().addTo(map);
      if (shops.length) map.fitBounds(L.latLngBounds(shops.map((s) => [s.lat, s.lng] as [number, number])).pad(0.2), { maxZoom: 14 });

      const loadOsm = () => {
        clearTimeout(timer);
        timer = setTimeout(async () => {
          if (map.getZoom() < OSM_MIN_ZOOM) {
            osmLayer.current?.clearLayers();
            setOsm({ state: "zoom", count: 0 });
            return;
          }
          const b = map.getBounds();
          const key = [b.getSouth(), b.getWest(), b.getNorth(), b.getEast()].map((n) => n.toFixed(2)).join(",");
          let list = cache.get(key);
          if (!list) {
            abort?.abort();
            abort = new AbortController();
            setOsm((o) => ({ ...o, state: "loading" }));
            try {
              const res = await fetch(OVERPASS, { method: "POST", body: new URLSearchParams({ data: overpassQuery(b) }), signal: abort.signal });
              if (!res.ok) throw new Error(String(res.status));
              list = parseOverpass(await res.json());
              cache.set(key, list);
            } catch (error) {
              if ((error as Error).name !== "AbortError") setOsm({ state: "error", count: 0 });
              return;
            }
          }
          osmLayer.current?.clearLayers();
          for (const s of list) {
            L.marker([s.lat, s.lng], { icon: L.divIcon(dot(COLORS.osm)), title: s.name || m.unnamed })
              .on("click", () => setSelected({ type: "osm", shop: s }))
              .addTo(osmLayer.current!);
          }
          setOsm({ state: "ready", count: list.length });
        }, 500);
      };
      map.on("moveend", loadOsm);
      loadOsm();
    });
    return () => {
      cancelled = true;
      clearTimeout(timer);
      abort?.abort();
      mapRef.current?.remove();
      mapRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- xarita bir marta yaratiladi
  }, []);

  // Platforma do'konlari (holati o'zgarsa — rangi ham).
  useEffect(() => {
    let cancelled = false;
    void import("leaflet").then((L) => {
      const layer = platformLayer.current;
      if (cancelled || !layer) return;
      layer.clearLayers();
      for (const s of shopList) {
        L.marker([s.lat, s.lng], { icon: L.divIcon(pin(COLORS[s.status])), title: s.name, zIndexOffset: 1000 })
          .on("click", () => setSelected({ type: "platform", shop: s }))
          .addTo(layer);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [shopList, osm.state]);

  // Qatlamlarni yoqish/o'chirish.
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    for (const [layer, on] of [
      [platformLayer.current, showPlatform],
      [osmLayer.current, showOsm],
    ] as const) {
      if (!layer) continue;
      if (on && !map.hasLayer(layer)) layer.addTo(map);
      if (!on && map.hasLayer(layer)) map.removeLayer(layer);
    }
  }, [showPlatform, showOsm]);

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

  const kindLabel = (k: string) => (m.kinds as Record<string, string>)[k] ?? m.kinds.other;
  const statusLabel = { active: m.statusActive, incoming: m.statusIncoming, outgoing: m.statusOutgoing, none: m.statusNone } as const;
  const osmNote = osm.state === "zoom" ? m.osmZoom : osm.state === "loading" ? m.osmLoading : osm.state === "error" ? m.osmError : fmt(m.osmCount, { n: osm.count });

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
      <div className="flex min-w-0 flex-col gap-3">
        <div className="flex flex-wrap items-center gap-2 text-[13px]">
          <Toggle on={showPlatform} onClick={() => setShowPlatform((v) => !v)} color={COLORS.none}>
            {fmt(m.layerPlatform, { n: shops.length })}
          </Toggle>
          <Toggle on={showOsm} onClick={() => setShowOsm((v) => !v)} color={COLORS.osm}>
            {m.layerOsm}
          </Toggle>
          <span className={clsx("flex items-center gap-1.5", osm.state === "error" ? "text-danger" : "text-muted")}>
            {osm.state === "loading" && <Loader2 size={14} className="animate-spin" aria-hidden />}
            {osmNote}
          </span>
        </div>
        <div ref={box} role="region" aria-label={m.title} className="relative z-0 h-[min(70dvh,640px)] min-h-[380px] overflow-hidden rounded-2xl border border-line" />
        <div className="flex flex-wrap gap-x-4 gap-y-1 text-[12px] text-muted">
          <Legend color={COLORS.active}>{m.statusActive}</Legend>
          <Legend color={COLORS.incoming}>{m.statusPending}</Legend>
          <Legend color={COLORS.none}>{m.statusNone}</Legend>
          <Legend color={COLORS.osm} round>
            {m.legendOsm}
          </Legend>
          <span>{fmt(m.noLocation, { n: Math.max(0, total - shops.length) })}</span>
        </div>
      </div>

      <aside className="glass-card flex flex-col gap-3 self-start rounded-2xl p-5 lg:sticky lg:top-24" aria-live="polite">
        {!selected ? (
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
                <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-surface-2 text-muted">
                  <Store size={18} aria-hidden />
                </span>
              )}
              <div className="min-w-0 flex-1">
                <p className="flex items-center gap-1 font-semibold">
                  <span className="truncate">{selected.shop.name || m.unnamed}</span>
                  {selected.type === "platform" && selected.shop.verified && <BadgeCheck size={15} className="shrink-0 text-accent" aria-label={t.catalog.verified} />}
                </p>
                <p className="text-[13px] text-muted">{selected.type === "platform" ? `${t.regions[selected.shop.region]} · ${statusLabel[selected.shop.status]}` : `${kindLabel(selected.shop.kind)} · OpenStreetMap`}</p>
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
                </div>
              </>
            ) : (
              <>
                {(selected.shop.address || selected.shop.phone || selected.shop.hours) && (
                  <ul className="flex flex-col gap-1 text-[13px]">
                    {selected.shop.address && <li>{selected.shop.address}</li>}
                    {selected.shop.phone && (
                      <li>
                        <a href={`tel:${selected.shop.phone.replace(/[^+\d]/g, "")}`} className="inline-flex items-center gap-1 font-semibold text-accent hover:underline">
                          <Phone size={13} aria-hidden />
                          {selected.shop.phone}
                        </a>
                      </li>
                    )}
                    {selected.shop.hours && <li className="text-muted">{selected.shop.hours}</li>}
                  </ul>
                )}
                <p className="text-[13px] text-muted">{m.osmHint}</p>
                <div className="flex flex-col gap-2">
                  <a href={`https://yandex.uz/maps/?pt=${selected.shop.lng},${selected.shop.lat}&z=18&l=map`} target="_blank" rel="noreferrer" className="inline-flex h-10 items-center justify-center gap-2 rounded-xl border border-line text-[14px] font-semibold hover:border-accent/40 hover:text-accent">
                    <ExternalLink size={15} aria-hidden />
                    {m.openYandex}
                  </a>
                  <a href={`https://www.google.com/maps/search/?api=1&query=${selected.shop.lat},${selected.shop.lng}`} target="_blank" rel="noreferrer" className="inline-flex h-10 items-center justify-center gap-2 rounded-xl border border-line text-[14px] font-semibold hover:border-accent/40 hover:text-accent">
                    <ExternalLink size={15} aria-hidden />
                    {m.openGoogle}
                  </a>
                  <CopyInvite link={companyLink} label={m.copyInvite} done={m.copied} />
                </div>
              </>
            )}
          </>
        )}
      </aside>
    </div>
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
