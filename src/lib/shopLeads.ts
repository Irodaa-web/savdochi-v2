import { z } from "zod";
import { normalizePhone } from "@/lib/phone";

/** Xaritadagi do'kon turlari (kompaniyalar bazaga qo'shgan do'konlar uchun). Tarjimasi: t.map.kinds. */
export const SHOP_KINDS = ["supermarket", "convenience", "general", "grocery", "greengrocer", "kiosk", "beverages", "butcher", "bakery", "dairy", "variety_store", "wholesale", "chemist", "hardware", "other"] as const;
export type ShopKind = (typeof SHOP_KINDS)[number];

/** O'zbekiston chegaralari (taxminan) — xaritadan tashqaridagi nuqtalar qabul qilinmaydi. */
export const UZ_BOUNDS = { south: 37.1, west: 55.9, north: 45.6, east: 73.2 } as const;

export type ShopLeadView = { id: string; name: string; kind: ShopKind; phone: string; address: string; lat: number; lng: number; mine: boolean; createdAt: string };

const phoneField = z
  .string()
  .trim()
  .max(30)
  .refine((v) => v === "" || normalizePhone(v) !== null, "phone")
  .transform((v) => (v ? normalizePhone(v)! : ""));

export const shopLeadSchema = z.object({
  name: z.string().trim().min(2, "name").max(80, "name"),
  kind: z.enum(SHOP_KINDS).default("general"),
  phone: phoneField.default(""),
  address: z.string().trim().max(160, "address").default(""),
  lat: z.number().min(UZ_BOUNDS.south, "location").max(UZ_BOUNDS.north, "location"),
  lng: z.number().min(UZ_BOUNDS.west, "location").max(UZ_BOUNDS.east, "location"),
});
export type ShopLeadInput = z.infer<typeof shopLeadSchema>;

export const bboxSchema = z.object({
  s: z.coerce.number().min(-90).max(90),
  w: z.coerce.number().min(-180).max(180),
  n: z.coerce.number().min(-90).max(90),
  e: z.coerce.number().min(-180).max(180),
});
