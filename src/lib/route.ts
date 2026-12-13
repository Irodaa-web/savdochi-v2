/** Yetkazish yo'nalishi: nuqtalarni aylanib chiqish tartibi (yaqin qo'shni usuli). */
export type RoutePoint = { lat: number; lng: number };

function km(a: RoutePoint, b: RoutePoint): number {
  const rad = (d: number) => (d * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(h));
}

/**
 * Indekslar tartibi: boshlanish — markazdan eng uzoq nuqta (yo'nalishning bir chekkasi), keyin har safar eng yaqin
 * borilmagan nuqta. Aniq eng qisqa yo'l emas, lekin qo'lda tuzilganidan ancha yaxshi va tez.
 */
export function orderRoute(points: RoutePoint[]): number[] {
  if (points.length <= 2) return points.map((_, i) => i);
  const c = { lat: points.reduce((s, p) => s + p.lat, 0) / points.length, lng: points.reduce((s, p) => s + p.lng, 0) / points.length };
  let current = points.reduce((best, p, i) => (km(p, c) > km(points[best]!, c) ? i : best), 0);
  const left = new Set(points.map((_, i) => i));
  const order: number[] = [];
  while (left.size) {
    order.push(current);
    left.delete(current);
    let next = -1;
    for (const i of left) if (next === -1 || km(points[current]!, points[i]!) < km(points[current]!, points[next]!)) next = i;
    if (next === -1) break;
    current = next;
  }
  return order;
}

/** Jami yo'l (km), tartib bo'yicha. */
export function routeKm(points: RoutePoint[]): number {
  let sum = 0;
  for (let i = 1; i < points.length; i++) sum += km(points[i - 1]!, points[i]!);
  return sum;
}

/** Google Maps yo'nalish havolasi (kalitsiz; Google ko'pi bilan 10 nuqtani qabul qiladi). */
export function googleRouteUrl(points: RoutePoint[]): string {
  return `https://www.google.com/maps/dir/${points
    .slice(0, 10)
    .map((p) => `${p.lat.toFixed(6)},${p.lng.toFixed(6)}`)
    .join("/")}`;
}

/** Yandex Xaritalar yo'nalish havolasi (avtomobilda). */
export function yandexRouteUrl(points: RoutePoint[]): string {
  return `https://yandex.uz/maps/?rtt=auto&rtext=${points.map((p) => `${p.lat.toFixed(6)},${p.lng.toFixed(6)}`).join("~")}`;
}
