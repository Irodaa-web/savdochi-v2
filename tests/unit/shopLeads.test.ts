import { describe, expect, it } from "vitest";
import { bboxSchema, shopLeadSchema } from "@/lib/shopLeads";

const base = { name: "Baraka market", lat: 41.31, lng: 69.28 };

describe("xaritaga do'kon qo'shish", () => {
  it("telefon yagona ko'rinishga keltiriladi, bo'sh maydonlar standart", () => {
    const r = shopLeadSchema.parse({ ...base, phone: "90 123 45 67" });
    expect(r).toMatchObject({ name: "Baraka market", kind: "general", phone: "+998901234567", address: "" });
    expect(shopLeadSchema.parse(base).phone).toBe("");
  });

  it("noto'g'ri qiymatlar rad etiladi", () => {
    expect(shopLeadSchema.safeParse({ ...base, name: " a " }).success).toBe(false);
    expect(shopLeadSchema.safeParse({ ...base, phone: "12345" }).success).toBe(false);
    expect(shopLeadSchema.safeParse({ ...base, kind: "casino" }).success).toBe(false);
  });

  it("O'zbekistondan tashqaridagi joy qabul qilinmaydi", () => {
    expect(shopLeadSchema.safeParse({ ...base, lat: 55.75, lng: 37.62 }).success).toBe(false); // Moskva
    expect(shopLeadSchema.safeParse({ ...base, lat: 39.65, lng: 66.96 }).success).toBe(true); // Samarqand
    expect(shopLeadSchema.safeParse({ ...base, lat: 42.46, lng: 59.6 }).success).toBe(true); // Nukus
  });

  it("xarita hududi so'rov qatoridan o'qiladi", () => {
    expect(bboxSchema.parse({ s: "41.2", w: "69.1", n: "41.4", e: "69.4" })).toEqual({ s: 41.2, w: 69.1, n: 41.4, e: 69.4 });
    expect(bboxSchema.safeParse({ s: "x", w: "69", n: "41", e: "69" }).success).toBe(false);
  });
});
