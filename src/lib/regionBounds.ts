import type { RegionCode } from "@/lib/regions";

/** Hudud chegarasi (taxminiy to'rtburchak): janub, g'arb, shimol, sharq. */
export type Bounds = { s: number; w: number; n: number; e: number };

/** Butun O'zbekiston. */
export const UZBEKISTAN: Bounds = { s: 37.15, w: 55.95, n: 45.6, e: 73.2 };

/** Viloyatlar (xaritani tanlangan hududga yaqinlashtirish uchun; aniq chegara emas). */
export const REGION_BOUNDS: Record<RegionCode, Bounds> = {
  tashkent_city: { s: 41.2, w: 69.12, n: 41.42, e: 69.45 },
  tashkent: { s: 40.75, w: 68.65, n: 42.3, e: 71.3 },
  andijan: { s: 40.45, w: 71.95, n: 41.0, e: 73.15 },
  namangan: { s: 40.75, w: 70.65, n: 41.65, e: 72.2 },
  fergana: { s: 40.05, w: 70.4, n: 40.8, e: 72.1 },
  syrdarya: { s: 40.05, w: 68.1, n: 40.95, e: 69.15 },
  jizzakh: { s: 39.65, w: 66.65, n: 41.1, e: 68.65 },
  samarkand: { s: 39.15, w: 65.85, n: 40.45, e: 67.8 },
  kashkadarya: { s: 37.95, w: 64.95, n: 39.6, e: 67.55 },
  surkhandarya: { s: 37.15, w: 66.55, n: 38.9, e: 68.4 },
  bukhara: { s: 38.95, w: 62.15, n: 41.3, e: 65.95 },
  navoi: { s: 39.6, w: 63.1, n: 42.95, e: 66.75 },
  khorezm: { s: 40.95, w: 60.05, n: 42.05, e: 61.95 },
  karakalpakstan: { s: 41.1, w: 55.95, n: 45.6, e: 62.15 },
};
