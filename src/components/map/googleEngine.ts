/// <reference types="google.maps" />
import { markerSvg, TASHKENT, type Box, type ExternalShop, type LatLng, type LayerId, type MapEngine } from "./engine";

/**
 * Google Places turlari: ulgurji savdo mijozi bo'lishi mumkin bo'lgan do'konlar
 * (https://developers.google.com/maps/documentation/places/web-service/place-types, A jadvali).
 */
export const GOOGLE_SHOP_TYPES = [
  "convenience_store",
  "grocery_store",
  "supermarket",
  "market",
  "food_store",
  "butcher_shop",
  "liquor_store",
  "bakery",
  "hardware_store",
  "home_improvement_store",
  "home_goods_store",
  "discount_store",
  "department_store",
  "warehouse_store",
  "wholesaler",
  "electronics_store",
  "cell_phone_store",
];
/** Turlar ro'yxatidan biri rad etilsa — eng asosiylari bilan qayta uriniladi. */
const CORE_TYPES = ["convenience_store", "grocery_store", "supermarket", "market"];
/**
 * Faqat "Pro" darajadagi maydonlar so'raladi (telefon va ish vaqti — qimmatroq "Enterprise" darajada;
 * ular Google Maps'da ochilganda ko'rinadi).
 */
const FIELDS = ["id", "displayName", "location", "formattedAddress", "primaryTypeDisplayName", "googleMapsURI"];
/** Qidiruv shu masshtabdan boshlab (aks holda 20 ta natija katta hududda yo'qolib ketadi). */
export const GOOGLE_MIN_ZOOM = 14;

declare global {
  interface Window {
    __svGmapsReady?: () => void;
    gm_authFailure?: () => void;
  }
}

let loading: Promise<void> | null = null;

/** Google Maps JavaScript API skriptini bir marta yuklaydi. */
function loadGoogle(key: string, language: string): Promise<void> {
  if (typeof google !== "undefined" && typeof (google.maps as Partial<typeof google.maps> | undefined)?.importLibrary === "function") return Promise.resolve();
  loading ??= new Promise<void>((resolve, reject) => {
    window.__svGmapsReady = () => resolve();
    const s = document.createElement("script");
    s.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(key)}&v=weekly&loading=async&language=${language}&region=UZ&callback=__svGmapsReady`;
    s.async = true;
    s.onerror = () => {
      loading = null;
      s.remove();
      reject(new Error("google-maps-load"));
    };
    document.head.appendChild(s);
  });
  return loading;
}

/**
 * Google Maps: xarita va Google'dagi do'konlar (Places API). Google shartlariga ko'ra Google do'konlari faqat
 * Google xaritasida ko'rsatiladi va bazaga saqlanmaydi. onFail — kalit ishlamasa (Leaflet'ga qaytish uchun).
 */
export async function createGoogleEngine(el: HTMLElement, key: string, language: string, onFail: () => void): Promise<MapEngine> {
  window.gm_authFailure = onFail;
  await loadGoogle(key, language);
  const [{ Map: GoogleMap }, { Marker }, { LatLngBounds, Size, Point }, { Place }] = await Promise.all([
    google.maps.importLibrary("maps") as Promise<google.maps.MapsLibrary>,
    google.maps.importLibrary("marker") as Promise<google.maps.MarkerLibrary>,
    google.maps.importLibrary("core") as Promise<google.maps.CoreLibrary>,
    google.maps.importLibrary("places") as Promise<google.maps.PlacesLibrary>,
  ]);

  const map = new GoogleMap(el, {
    center: TASHKENT,
    zoom: 12,
    mapTypeControl: false,
    streetViewControl: false,
    fullscreenControl: false,
    clickableIcons: false,
  });
  const markers: Record<LayerId, google.maps.Marker[]> = { platform: [], own: [], external: [] };
  const visible: Record<LayerId, boolean> = { platform: true, own: true, external: true };
  const zIndex: Record<LayerId, number> = { external: 1, own: 500, platform: 1000 };
  const listeners: google.maps.MapsEventListener[] = [];
  let draft: google.maps.Marker | null = null;

  const icon = (shape: Parameters<typeof markerSvg>[0], color: string, label?: string): google.maps.Icon => {
    const s = markerSvg(shape, color, label);
    return { url: `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(s.svg)}`, scaledSize: new Size(s.w, s.h), anchor: new Point(s.ax, s.ay) };
  };

  const search = async (center: LatLng, radius: number, types: string[]) =>
    Place.searchNearby({ fields: FIELDS, locationRestriction: { center, radius }, includedTypes: types, maxResultCount: 20, rankPreference: "DISTANCE", language, region: "uz" });

  return {
    kind: "google",
    setMarkers(layer, list, onClick) {
      for (const m of markers[layer]) m.setMap(null);
      markers[layer] = list.map((m) => {
        const marker = new Marker({ position: { lat: m.lat, lng: m.lng }, map, title: m.title, icon: icon(m.shape, m.color, m.label), zIndex: zIndex[layer], visible: visible[layer] });
        marker.addListener("click", () => onClick(m.id));
        return marker;
      });
    },
    setVisible(layer, on) {
      visible[layer] = on;
      for (const m of markers[layer]) m.setVisible(on);
    },
    setDraft(point) {
      draft?.setMap(null);
      draft = point ? new Marker({ position: point, map, icon: icon("draft", ""), zIndex: 2000, clickable: false }) : null;
    },
    setPicking(on) {
      map.setOptions({ draggableCursor: on ? "crosshair" : null });
    },
    onMove(cb) {
      listeners.push(map.addListener("idle", cb));
    },
    onClick(cb) {
      listeners.push(
        map.addListener("click", (e: google.maps.MapMouseEvent) => {
          if (e.latLng) cb({ lat: e.latLng.lat(), lng: e.latLng.lng() });
        }),
      );
    },
    bounds(): Box {
      const b = map.getBounds();
      if (!b) return { s: TASHKENT.lat - 0.05, w: TASHKENT.lng - 0.05, n: TASHKENT.lat + 0.05, e: TASHKENT.lng + 0.05 };
      const sw = b.getSouthWest();
      const ne = b.getNorthEast();
      return { s: sw.lat(), w: sw.lng(), n: ne.lat(), e: ne.lng() };
    },
    zoom: () => map.getZoom() ?? 12,
    center(): LatLng {
      const c = map.getCenter();
      return c ? { lat: c.lat(), lng: c.lng() } : TASHKENT;
    },
    fit(points, maxZoom) {
      if (!points.length) return;
      const b = new LatLngBounds();
      for (const p of points) b.extend(p);
      map.fitBounds(b, 40);
      google.maps.event.addListenerOnce(map, "idle", () => {
        if ((map.getZoom() ?? 0) > maxZoom) map.setZoom(maxZoom);
      });
    },
    fitBox(b) {
      map.fitBounds({ south: b.s, west: b.w, north: b.n, east: b.e }, 24);
    },
    panTo(p, zoom) {
      map.setCenter(p);
      if (zoom) map.setZoom(zoom);
    },
    async searchNearby(center, radius) {
      let result: { places: google.maps.places.Place[] };
      try {
        result = await search(center, radius, GOOGLE_SHOP_TYPES);
      } catch {
        result = await search(center, radius, CORE_TYPES);
      }
      return result.places.flatMap((p): ExternalShop[] => {
        const loc = p.location;
        if (!loc) return [];
        return [
          {
            id: `google:${p.id}`,
            source: "google",
            name: p.displayName ?? "",
            kind: p.primaryTypeDisplayName ?? "",
            lat: loc.lat(),
            lng: loc.lng(),
            address: p.formattedAddress ?? "",
            phone: "",
            hours: "",
            url: p.googleMapsURI ?? "",
          },
        ];
      });
    },
    destroy() {
      for (const l of listeners) l.remove();
      for (const layer of Object.values(markers)) for (const m of layer) m.setMap(null);
      draft?.setMap(null);
      if (window.gm_authFailure === onFail) window.gm_authFailure = undefined;
      el.replaceChildren();
    },
  };
}
