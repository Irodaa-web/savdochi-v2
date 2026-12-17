/* eslint-disable @typescript-eslint/no-explicit-any -- Yandex JS API 2.1 dinamik yuklanadi; turlari to'liq emas */
import { markerSvg, pinHtml, TASHKENT, type Box, type LatLng, type LayerId, type MapEngine, type MarkerSpec, type RouteInfo, type RouteStep } from "./engine";

declare global {
  interface Window {
    ymaps?: any;
  }
}

let loading: Promise<any> | null = null;

/** Yandex Xaritalar JavaScript API 2.1 ni bir marta yuklaydi (lang: uz_UZ / ru_RU / en_US). */
function loadYandex(key: string, lang: string): Promise<any> {
  if (window.ymaps?.ready) return new Promise((resolve, reject) => window.ymaps.ready(() => resolve(window.ymaps), reject));
  loading ??= new Promise((resolve, reject) => {
    const s = document.createElement("script");
    s.src = `https://api-maps.yandex.ru/2.1/?apikey=${encodeURIComponent(key)}&lang=${lang}`;
    s.async = true;
    s.onload = () => {
      if (!window.ymaps?.ready) return reject(new Error("ymaps-missing"));
      window.ymaps.ready(() => resolve(window.ymaps), (e: unknown) => reject(e instanceof Error ? e : new Error("ymaps-ready")));
    };
    s.onerror = () => {
      loading = null;
      s.remove();
      reject(new Error("ymaps-load"));
    };
    document.head.appendChild(s);
  });
  return loading;
}

/** Belgi HTML'i nuqtaga nisbatan joylashadi: pin — pastki o'rtasi nuqtada, boshqalari — markazi. */
function placed(m: MarkerSpec): { html: string; shape: object; z: number } {
  if (m.avatar || (m.shape === "pin" && m.label)) {
    return { html: `<div class="sv-anchor" style="left:-22px;top:-52px">${pinHtml(m)}</div>`, shape: { type: "Rectangle", coordinates: [[-22, -52], [22, 0]] }, z: 1000 };
  }
  const s = markerSvg(m.shape, m.color, m.label);
  return {
    html: `<div class="sv-anchor sv-pop" style="left:${-s.ax}px;top:${-s.ay}px" title="${m.title.replace(/"/g, "&quot;")}">${s.svg}</div>`,
    shape: { type: "Rectangle", coordinates: [[-s.ax, -s.ay], [s.w - s.ax, s.h - s.ay]] },
    z: m.shape === "square" ? 500 : 100,
  };
}

/**
 * Yandex Xaritalar: belgilar avatar ko'rinishida, platforma do'konlari guruhlanadi (uzoqdan — raqamli doira),
 * mashina marshruti va burilishlar xaritaning o'zida. Bepul kalit shartlariga ko'ra Yandex logotipi va
 * "Yandex Xaritalarda ochish" tugmasi ko'rinib turadi.
 */
export async function createYandexEngine(el: HTMLElement, key: string, locale: string): Promise<MapEngine> {
  const ymaps = await loadYandex(key, locale === "en" ? "en_US" : locale === "ru" ? "ru_RU" : "uz_UZ");
  const map = new ymaps.Map(
    el,
    { center: [TASHKENT.lat, TASHKENT.lng], zoom: 6, controls: ["zoomControl", "geolocationControl", "trafficControl", "fullscreenControl"] },
    { yandexMapDisablePoiInteractivity: true, suppressMapOpenBlock: false },
  );
  const Html = ymaps.templateLayoutFactory.createClass("{{ properties.html|raw }}");
  // Guruh: nechta do'kon borligi (Yandex shabloni; o'lcham — .sv-cluster).
  const ClusterLayout = ymaps.templateLayoutFactory.createClass(
    '<div class="sv-anchor" style="left:-25px;top:-25px"><div class="sv-cluster" style="--size:50px"><span>{{ properties.geoObjects.length }}</span></div></div>',
  );
  const clusterer = new ymaps.Clusterer({
    clusterIconLayout: ClusterLayout,
    clusterIconShape: { type: "Circle", coordinates: [0, 0], radius: 26 },
    gridSize: 80,
    groupByCoordinates: false,
    clusterDisableClickZoom: false,
    clusterHasBalloon: false,
    clusterHasHint: false,
    zoomMargin: 60,
  });
  const layers: Record<LayerId, any> = { platform: clusterer, own: new ymaps.GeoObjectCollection(), external: new ymaps.GeoObjectCollection() };
  const visible: Record<LayerId, boolean> = { platform: true, own: true, external: true };
  for (const layer of Object.values(layers)) map.geoObjects.add(layer);
  let draft: any = null;
  let me: any = null;
  let route: any = null;
  let cursor: any = null;

  const placemark = (p: LatLng, html: string, shape: object, extra: object = {}) =>
    new ymaps.Placemark([p.lat, p.lng], { html }, { iconLayout: Html, iconShape: shape, hasBalloon: false, hasHint: false, ...extra });

  return {
    kind: "yandex",
    clusters: true,
    setMarkers(layer, list, onClick) {
      layers[layer].removeAll();
      const objects = list.map((m) => {
        const { html, shape, z } = placed(m);
        const pm = placemark(m, html, shape, { zIndex: z, zIndexHover: z + 10 });
        pm.properties.set("hintContent", m.title);
        pm.events.add("click", () => onClick(m.id));
        return pm;
      });
      if (layer === "platform") clusterer.add(objects);
      else for (const o of objects) layers[layer].add(o);
    },
    setVisible(layer, on) {
      if (visible[layer] === on) return;
      visible[layer] = on;
      if (on) map.geoObjects.add(layers[layer]);
      else map.geoObjects.remove(layers[layer]);
    },
    setDraft(point) {
      if (draft) map.geoObjects.remove(draft);
      draft = null;
      if (!point) return;
      const s = markerSvg("draft", "");
      draft = placemark(point, `<div class="sv-anchor sv-pop" style="left:${-s.ax}px;top:${-s.ay}px">${s.svg}</div>`, { type: "Rectangle", coordinates: [[-s.ax, -s.ay], [s.w - s.ax, s.h - s.ay]] }, { zIndex: 3000 });
      map.geoObjects.add(draft);
    },
    setPicking(on) {
      if (on && !cursor) cursor = map.cursors.push("crosshair");
      if (!on && cursor) {
        cursor.remove();
        cursor = null;
      }
    },
    onMove(cb) {
      map.events.add("boundschange", cb);
    },
    onClick(cb) {
      map.events.add("click", (e: any) => {
        const [lat, lng] = e.get("coords") as [number, number];
        cb({ lat, lng });
      });
    },
    bounds(): Box {
      const [[s, w], [n, e]] = map.getBounds() as [[number, number], [number, number]];
      return { s, w, n, e };
    },
    zoom: () => map.getZoom(),
    center(): LatLng {
      const [lat, lng] = map.getCenter() as [number, number];
      return { lat, lng };
    },
    fit(points, maxZoom) {
      if (!points.length) return;
      if (points.length === 1) {
        map.setCenter([points[0]!.lat, points[0]!.lng], maxZoom);
        return;
      }
      const lats = points.map((p) => p.lat);
      const lngs = points.map((p) => p.lng);
      void map.setBounds([[Math.min(...lats), Math.min(...lngs)], [Math.max(...lats), Math.max(...lngs)]], { checkZoomRange: true, zoomMargin: 60 }).then(() => {
        if (map.getZoom() > maxZoom) map.setZoom(maxZoom);
      });
    },
    fitBox(b) {
      void map.setBounds([[b.s, b.w], [b.n, b.e]], { checkZoomRange: true, duration: 500 });
    },
    panTo(p, zoom) {
      void map.setCenter([p.lat, p.lng], zoom ?? map.getZoom(), { duration: 300 });
    },
    setMe(p) {
      if (!p) {
        if (me) map.geoObjects.remove(me);
        me = null;
        return;
      }
      if (me) me.geometry.setCoordinates([p.lat, p.lng]);
      else {
        me = placemark(p, '<div class="sv-anchor" style="left:-11px;top:-11px"><div class="sv-me"></div></div>', { type: "Circle", coordinates: [0, 0], radius: 11 }, { zIndex: 4000 });
        map.geoObjects.add(me);
      }
    },
    route(points) {
      if (route) map.geoObjects.remove(route);
      const mr = new ymaps.multiRouter.MultiRoute(
        { referencePoints: points.map((p) => [p.lat, p.lng]), params: { routingMode: "auto", results: 1 } },
        {
          boundsAutoApply: true,
          zoomMargin: 60,
          routeActiveStrokeWidth: 7,
          routeActiveStrokeColor: "#2563eb",
          routeActiveStrokeStyle: "solid",
          routeStrokeColor: "#93c5fd",
          wayPointStartIconFillColor: "#2563eb",
          wayPointFinishIconFillColor: "#16a34a",
          wayPointIconFillColor: "#2563eb",
        },
      );
      route = mr;
      map.geoObjects.add(mr);
      return new Promise<RouteInfo>((resolve, reject) => {
        mr.model.events.add("requestsuccess", () => {
          const r = mr.model.getRoutes()[0];
          if (!r) return reject(new Error("no-route"));
          const props = r.properties;
          const steps: RouteStep[] = [];
          const path: LatLng[] = [];
          for (const p of r.getPaths()) {
            for (const seg of p.getSegments()) {
              const coords = (seg.geometry?.getCoordinates?.() ?? []) as [number, number][];
              const sp = seg.properties;
              const first = coords[0];
              if (first) steps.push({ action: String(sp?.get("action") ?? "none"), street: String(sp?.get("street") ?? ""), distance: Number(sp?.get("distance")?.value ?? 0), point: { lat: first[0], lng: first[1] } });
              for (const [lat, lng] of coords) path.push({ lat, lng });
            }
          }
          const end = points[points.length - 1]!;
          steps.push({ action: "arrive", street: "", distance: 0, point: end });
          resolve({ distance: Number(props.get("distance")?.value ?? 0), duration: Number((props.get("durationInTraffic") ?? props.get("duration"))?.value ?? 0), steps, path });
        });
        mr.model.events.add("requestfail", () => reject(new Error("route-fail")));
      });
    },
    clearRoute() {
      if (route) map.geoObjects.remove(route);
      route = null;
    },
    destroy() {
      cursor?.remove();
      map.destroy();
    },
  };
}
