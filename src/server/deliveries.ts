import "server-only";
import { connectDb } from "@/lib/db";
import type { OrderStatus } from "@/lib/orders";
import type { RegionCode } from "@/lib/regions";
import { Order } from "@/models/Order";
import { User } from "@/models/User";

export type DeliveryStop = {
  id: string;
  number: number;
  status: OrderStatus;
  shop: string;
  phone: string;
  region: RegionCode;
  address: string;
  lat: number | null;
  lng: number | null;
  /** Yetkazish sanasi (Toshkent kuni, YYYY-MM-DD) — kompaniya belgilagan bo'lsa. */
  day: string | null;
  total: number;
  items: number;
};

const TASHKENT_OFFSET_MS = 5 * 3_600_000;
/** Toshkent bo'yicha sana (YYYY-MM-DD). */
export const tashkentKey = (at: Date | number) => new Date(new Date(at).getTime() + TASHKENT_OFFSET_MS).toISOString().slice(0, 10);

/**
 * Kompaniyaning yetkazilishi kerak bo'lgan buyurtmalari: yangi, tasdiqlangan va yo'lda (olib ketish emas).
 * Xarita va ro'yxat uchun; ko'pi bilan 300 ta, avval sanasi yaqinlari.
 */
export async function deliveryStops(sellerId: string): Promise<{ stops: DeliveryStop[]; today: string; tomorrow: string }> {
  await connectDb();
  const rows = await Order.find(
    { seller: sellerId, status: { $in: ["new", "confirmed", "shipped"] }, "delivery.method": { $ne: "pickup" } },
    { number: 1, status: 1, buyer: 1, delivery: 1, total: 1, items: 1, createdAt: 1 },
  )
    .sort({ "delivery.date": 1, createdAt: 1 })
    .limit(300)
    .lean();
  const shops = await User.find({ _id: { $in: [...new Set(rows.map((r) => String(r.buyer)))] } }, { name: 1 }).lean();
  const nameOf = new Map(shops.map((s) => [String(s._id), s.name]));
  const now = Date.now();
  return {
    today: tashkentKey(now),
    tomorrow: tashkentKey(now + 86_400_000),
    stops: rows.map((r) => ({
      id: String(r._id),
      number: r.number,
      status: r.status,
      shop: nameOf.get(String(r.buyer)) ?? "",
      phone: r.delivery?.phone ?? "",
      region: r.delivery?.region,
      address: r.delivery?.address ?? "",
      lat: typeof r.delivery?.lat === "number" ? r.delivery.lat : null,
      lng: typeof r.delivery?.lng === "number" ? r.delivery.lng : null,
      day: r.delivery?.date ? tashkentKey(r.delivery.date) : null,
      total: r.total,
      items: r.items?.length ?? 0,
    })),
  };
}
