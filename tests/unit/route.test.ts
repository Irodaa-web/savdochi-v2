import { describe, expect, it } from "vitest";
import { googleRouteUrl, orderRoute, routeKm, yandexRouteUrl } from "@/lib/route";

describe("yetkazish yo'nalishi", () => {
  it("chiziq bo'ylab nuqtalar ketma-ket aylaniladi (bir chekkadan boshlab)", () => {
    const pts = [41.3, 41.34, 41.31, 41.33, 41.32].map((lat) => ({ lat, lng: 69.28 }));
    const order = orderRoute(pts).map((i) => pts[i]!.lat);
    expect(order).toEqual(order[0] === 41.3 ? [41.3, 41.31, 41.32, 41.33, 41.34] : [41.34, 41.33, 41.32, 41.31, 41.3]);
  });

  it("har bir nuqta bir marta, yo'l tasodifiy tartibdan uzun emas", () => {
    const pts = Array.from({ length: 12 }, (_, i) => ({ lat: 41.2 + ((i * 37) % 11) / 100, lng: 69.1 + ((i * 53) % 13) / 100 }));
    const order = orderRoute(pts);
    expect([...order].sort((a, b) => a - b)).toEqual(pts.map((_, i) => i));
    expect(routeKm(order.map((i) => pts[i]!))).toBeLessThanOrEqual(routeKm(pts));
  });

  it("havolalar", () => {
    const pts = Array.from({ length: 12 }, (_, i) => ({ lat: 41 + i / 100, lng: 69 }));
    expect(googleRouteUrl(pts).split("/dir/")[1]!.split("/")).toHaveLength(10);
    expect(yandexRouteUrl(pts.slice(0, 2))).toBe("https://yandex.uz/maps/?rtt=auto&rtext=41.000000,69.000000~41.010000,69.000000");
    expect(orderRoute([])).toEqual([]);
  });
});
