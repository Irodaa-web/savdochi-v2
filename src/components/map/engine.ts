/**
 * Xarita "dvigateli" — Leaflet (OpenStreetMap) yoki Google Maps. Do'konlar xaritasi komponenti
 * qaysi biri ishlayotganini bilmaydi: belgilar, qatlamlar, bosish va ko'rinib turgan hudud shu interfeys orqali.
 */
export type LatLng = { lat: number; lng: number };
export type Box = { s: number; w: number; n: number; e: number };
export type LayerId = "platform" | "own" | "external";
export type MarkerShape = "pin" | "dot" | "square" | "draft";
export type MarkerSpec = {
  id: string;
  lat: number;
  lng: number;
  title: string;
  color: string;
  shape: MarkerShape;
  /** Belgi ichidagi raqam (masalan, yetkazish tartibi). */
  label?: string;
  /** Do'kon rasmi yoki bosh harflari (HTML belgilarni qo'llaydigan dvigatellarda). */
  avatar?: { name: string; logo?: string };
  /** Diqqat talab qiladi (masalan, hamkorlik so'rovi) — belgi atrofida to'lqin. */
  pulse?: boolean;
};

/** Mashina marshrutidagi bitta qadam (burilish). action — Yandex manevr kodi (left, right, slight right, uturn...). */
export type RouteStep = { action: string; street: string; distance: number; point: LatLng };
export type RouteInfo = { distance: number; duration: number; steps: RouteStep[]; path: LatLng[] };

/** Platformada ro'yxatdan o'tmagan do'kon: OpenStreetMap yoki Google Maps'dan. */
export type ExternalShop = {
  id: string;
  source: "osm" | "google";
  name: string;
  /** OpenStreetMap — tur kodi (tarjima qilinadi); Google — tayyor nom (foydalanuvchi tilida). */
  kind: string;
  lat: number;
  lng: number;
  address: string;
  phone: string;
  hours: string;
  url: string;
};

export interface MapEngine {
  kind: "osm" | "google" | "yandex";
  /** Belgilar guruhlanadimi (uzoqdan — raqamli doira). */
  clusters?: boolean;
  setMarkers(layer: LayerId, markers: MarkerSpec[], onClick: (id: string) => void): void;
  setVisible(layer: LayerId, on: boolean): void;
  /** Yangi do'kon joyi (qo'shish formasi ochiq bo'lganda). */
  setDraft(point: LatLng | null): void;
  /** Joy tanlash rejimi: kursor "+" ko'rinishida. */
  setPicking(on: boolean): void;
  onMove(cb: () => void): void;
  onClick(cb: (p: LatLng) => void): void;
  bounds(): Box;
  zoom(): number;
  center(): LatLng;
  fit(points: LatLng[], maxZoom: number): void;
  /** Hududni to'liq ko'rsatish (viloyat yoki butun O'zbekiston). */
  fitBox(box: Box): void;
  /** Faqat Yandex: mashina marshruti xaritada (birinchi nuqta — boshlanish). */
  route?: (points: LatLng[]) => Promise<RouteInfo>;
  clearRoute?: () => void;
  /** Foydalanuvchining joyi (yo'l ko'rsatishda). */
  setMe?: (p: LatLng | null) => void;
  panTo(p: LatLng, zoom?: number): void;
  /** Faqat Google: xaritaning shu qismidagi do'konlarni qidirish. */
  searchNearby?: (center: LatLng, radius: number) => Promise<ExternalShop[]>;
  destroy(): void;
}

export const TASHKENT: LatLng = { lat: 41.3111, lng: 69.2797 };

/** Avatar ranglari — saytdagi Avatar komponenti bilan bir xil (ko'k gammadagi gradientlar). */
const COVER_HEX = [
  ["#2563eb", "#6366f1", "#38bdf8"],
  ["#0284c7", "#3b82f6", "#22d3ee"],
  ["#4f46e5", "#2563eb", "#a78bfa"],
  ["#0891b2", "#0ea5e9", "#60a5fa"],
  ["#1d4ed8", "#0284c7", "#2dd4bf"],
] as const;
export function coverGradient(name: string): string {
  let h = 0;
  for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  const [a, b, c] = COVER_HEX[h % COVER_HEX.length]!;
  return `linear-gradient(135deg,${a},${b} 55%,${c})`;
}

const esc = (v: string) => v.replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[ch]!);
const initialsOf = (name: string) =>
  name
    .split(/[\s,]+/)
    .filter((w) => /\p{L}/u.test(w))
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join("") || "?";

/**
 * Do'kon belgisi (HTML): avatar (rasm yoki gradientdagi bosh harflar), holat rangidagi halqa, pastda uchli dum.
 * Uslublari — globals.css dagi .sv-pin (paydo bo'lish va to'lqin animatsiyasi bilan).
 */
export function pinHtml(m: Pick<MarkerSpec, "color" | "avatar" | "pulse" | "label" | "title">, selected = false): string {
  const name = m.avatar?.name ?? m.title;
  const face = m.avatar?.logo
    ? `<img src="${esc(m.avatar.logo)}" alt="" loading="lazy" />`
    : `<span>${esc(m.label ?? initialsOf(name))}</span>`;
  return `<div class="sv-pin${selected ? " is-selected" : ""}${m.pulse ? " is-pulse" : ""}" style="--pin:${esc(m.color)}" title="${esc(m.title)}"><i class="sv-pin__wave"></i><b class="sv-pin__face" style="background:${m.label && !m.avatar ? esc(m.color) : coverGradient(name)}">${face}</b><i class="sv-pin__tip"></i></div>`;
}


/** Belgi rasmi (SVG): ikkala dvigatelda bir xil ko'rinadi. */
export function markerSvg(shape: MarkerShape, color: string, label?: string): { svg: string; w: number; h: number; ax: number; ay: number } {
  switch (shape) {
    case "pin":
    case "draft": {
      const fill = shape === "draft" ? "#e11d48" : color;
      return {
        svg: `<svg xmlns="http://www.w3.org/2000/svg" width="26" height="34" viewBox="0 0 26 34"><path d="M13 32.5S2 20.6 2 13a11 11 0 0 1 22 0c0 7.6-11 19.5-11 19.5z" fill="${fill}" stroke="#fff" stroke-width="2"/>${
          label
            ? `<text x="13" y="17" text-anchor="middle" font-family="system-ui,sans-serif" font-size="${label.length > 2 ? 9 : 11}" font-weight="700" fill="#fff">${label.replace(/[^\w]/g, "")}</text>`
            : `<circle cx="13" cy="13" r="4.2" fill="#fff"/>`
        }</svg>`,
        w: 26,
        h: 34,
        ax: 13,
        ay: 33,
      };
    }
    case "square":
      return {
        svg: `<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 16 16"><rect x="1.5" y="1.5" width="13" height="13" rx="3.5" fill="${color}" stroke="#fff" stroke-width="2"/></svg>`,
        w: 16,
        h: 16,
        ax: 8,
        ay: 8,
      };
    default:
      return {
        svg: `<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 14 14"><circle cx="7" cy="7" r="5.5" fill="${color}" stroke="#fff" stroke-width="2"/></svg>`,
        w: 14,
        h: 14,
        ax: 7,
        ay: 7,
      };
  }
}

/** Ikki nuqta orasidagi masofa, metrda. */
export function distance(a: LatLng, b: LatLng): number {
  const r = 6_371_000;
  const rad = (d: number) => (d * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * r * Math.asin(Math.sqrt(h));
}
