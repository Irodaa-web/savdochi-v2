import type * as Leaflet from "leaflet";
import { markerSvg, pinHtml, TASHKENT, type Box, type ExternalShop, type LatLng, type LayerId, type MapEngine } from "./engine";

const OVERPASS = "https://overpass-api.de/api/interpreter";
/** Ulgurji savdo uchun qiziq do'kon turlari (OpenStreetMap "shop" teglari). */
export const OSM_KINDS = ["supermarket", "convenience", "general", "grocery", "greengrocer", "kiosk", "beverages", "butcher", "bakery", "dairy", "variety_store", "wholesale", "chemist", "hardware"] as const;
/** OpenStreetMap do'konlari shu masshtabdan boshlab yuklanadi (aks holda so'rov juda katta bo'ladi). */
export const OSM_MIN_ZOOM = 13;

/** Leaflet + OpenStreetMap: Google kaliti sozlanmagan yoki Google yuklanmagan bo'lsa. */
export async function createLeafletEngine(el: HTMLElement): Promise<MapEngine> {
  const L = await import("leaflet");
  const map = L.map(el, { zoomControl: true, attributionControl: true }).setView([TASHKENT.lat, TASHKENT.lng], 12);
  L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 19, attribution: "© OpenStreetMap" }).addTo(map);
  const layers: Record<LayerId, Leaflet.LayerGroup> = { external: L.layerGroup().addTo(map), own: L.layerGroup().addTo(map), platform: L.layerGroup().addTo(map) };
  const zIndex: Record<LayerId, number> = { external: 0, own: 500, platform: 1000 };
  let draft: Leaflet.Marker | null = null;

  const icon = (shape: Parameters<typeof markerSvg>[0], color: string, label?: string) => {
    const s = markerSvg(shape, color, label);
    return L.divIcon({ className: "", html: s.svg, iconSize: [s.w, s.h], iconAnchor: [s.ax, s.ay] });
  };

  return {
    kind: "osm",
    setMarkers(layer, markers, onClick) {
      layers[layer].clearLayers();
      for (const m of markers) {
        const html = m.avatar ? L.divIcon({ className: "", html: pinHtml(m), iconSize: [44, 54], iconAnchor: [22, 52] }) : icon(m.shape, m.color, m.label);
        L.marker([m.lat, m.lng], { icon: html, title: m.title, zIndexOffset: zIndex[layer] })
          .on("click", () => onClick(m.id))
          .addTo(layers[layer]);
      }
    },
    setVisible(layer, on) {
      if (on && !map.hasLayer(layers[layer])) layers[layer].addTo(map);
      if (!on && map.hasLayer(layers[layer])) map.removeLayer(layers[layer]);
    },
    setDraft(point) {
      draft?.remove();
      draft = point ? L.marker([point.lat, point.lng], { icon: icon("draft", ""), zIndexOffset: 2000, keyboard: false }).addTo(map) : null;
    },
    setPicking(on) {
      map.getContainer().style.cursor = on ? "crosshair" : "";
    },
    onMove(cb) {
      map.on("moveend", cb);
    },
    onClick(cb) {
      map.on("click", (e: Leaflet.LeafletMouseEvent) => cb({ lat: e.latlng.lat, lng: e.latlng.lng }));
    },
    bounds(): Box {
      const b = map.getBounds();
      return { s: b.getSouth(), w: b.getWest(), n: b.getNorth(), e: b.getEast() };
    },
    zoom: () => map.getZoom(),
    center(): LatLng {
      const c = map.getCenter();
      return { lat: c.lat, lng: c.lng };
    },
    fit(points, maxZoom) {
      if (points.length) map.fitBounds(L.latLngBounds(points.map((p) => [p.lat, p.lng] as [number, number])).pad(0.2), { maxZoom });
    },
    panTo(p, zoom) {
      map.setView([p.lat, p.lng], zoom ?? map.getZoom());
    },
    fitBox(b) {
      map.flyToBounds([
        [b.s, b.w],
        [b.n, b.e],
      ], { duration: 0.6 });
    },
    destroy() {
      map.remove();
    },
  };
}

/** Overpass so'rovi: xaritaning ko'rinib turgan qismidagi do'konlar (ko'pi bilan 400 ta). */
function overpassQuery(b: Box): string {
  const box = [b.s, b.w, b.n, b.e].map((n) => n.toFixed(4)).join(",");
  const re = `^(${OSM_KINDS.join("|")})$`;
  return `[out:json][timeout:25];(node["shop"~"${re}"](${box});way["shop"~"${re}"](${box}););out center 400;`;
}

type OverpassElement = { type: string; id: number; lat?: number; lon?: number; center?: { lat: number; lon: number }; tags?: Record<string, string> };

export function parseOverpass(json: { elements?: OverpassElement[] }): ExternalShop[] {
  return (json.elements ?? []).flatMap((e) => {
    const lat = e.lat ?? e.center?.lat;
    const lng = e.lon ?? e.center?.lon;
    const tags = e.tags ?? {};
    if (lat == null || lng == null) return [];
    const address = [tags["addr:street"], tags["addr:housenumber"]].filter(Boolean).join(" ");
    return [{ id: `osm:${e.type}/${e.id}`, source: "osm" as const, name: tags.name ?? tags["name:uz"] ?? tags["name:ru"] ?? "", kind: tags.shop ?? "", lat, lng, address, phone: tags.phone ?? tags["contact:phone"] ?? "", hours: tags.opening_hours ?? "", url: "" }];
  });
}

/** OpenStreetMap do'konlari (bepul, Overpass API). */
export async function fetchOsmShops(box: Box, signal: AbortSignal): Promise<ExternalShop[]> {
  const res = await fetch(OVERPASS, { method: "POST", body: new URLSearchParams({ data: overpassQuery(box) }), signal });
  if (!res.ok) throw new Error(String(res.status));
  return parseOverpass(await res.json());
}
