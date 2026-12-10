import "server-only";
import { Types } from "mongoose";
import type { SessionUser } from "@/lib/auth/session";
import { connectDb } from "@/lib/db";
import type { RegionCode } from "@/lib/regions";
import { Order } from "@/models/Order";
import { User } from "@/models/User";
import { listDebts } from "./debts";
import { listPartners } from "./partners";

export type ShopStatus = "active" | "incoming" | "outgoing" | "rejected" | "none";

export type ShopRow = {
  id: string;
  name: string;
  region: RegionCode;
  logo: string;
  verified: boolean;
  status: ShopStatus;
  /** Tanlangan davrdagi savdo (bekor qilinganlarsiz). */
  periodValue: number;
  periodOrders: number;
  /** Butun vaqt davomidagi buyurtmalar. */
  totalOrders: number;
  debt: number;
  overdue: number;
  lastOrderAt: string | null;
};

/**
 * Kompaniyaning barcha do'konlari bir ro'yxatda: hamkorlar, so'rovlar va hamkorliksiz buyurtma bergan do'konlar —
 * davrdagi savdo, qarz va oxirgi buyurtma bilan (Analitika — "Do'konlar" paneli).
 */
export async function sellerShops(user: SessionUser, since: Date): Promise<ShopRow[]> {
  await connectDb();
  const seller = new Types.ObjectId(user.id);
  const [partners, debts, period, allTime] = await Promise.all([
    listPartners(user),
    listDebts(user),
    Order.aggregate<{ _id: Types.ObjectId; value: number; orders: number }>([
      { $match: { seller, status: { $ne: "cancelled" }, createdAt: { $gte: since } } },
      { $group: { _id: "$buyer", value: { $sum: "$total" }, orders: { $sum: 1 } } },
    ]),
    Order.aggregate<{ _id: Types.ObjectId; orders: number; last: Date }>([
      { $match: { seller, status: { $ne: "cancelled" } } },
      { $group: { _id: "$buyer", orders: { $sum: 1 }, last: { $max: "$createdAt" } } },
    ]),
  ]);
  const periodBy = new Map(period.map((r) => [String(r._id), r]));
  const allBy = new Map(allTime.map((r) => [String(r._id), r]));
  const debtBy = new Map(debts.rows.map((r) => [r.partner.id, r]));
  const rows = new Map<string, ShopRow>();
  const stats = (id: string) => ({
    periodValue: periodBy.get(id)?.value ?? 0,
    periodOrders: periodBy.get(id)?.orders ?? 0,
    totalOrders: allBy.get(id)?.orders ?? 0,
    debt: debtBy.get(id)?.outstanding ?? 0,
    overdue: debtBy.get(id)?.overdue ?? 0,
    lastOrderAt: allBy.get(id)?.last ? allBy.get(id)!.last.toISOString() : null,
  });
  for (const p of partners) {
    const status: ShopStatus = p.status === "active" ? "active" : p.status === "rejected" ? "rejected" : p.incoming ? "incoming" : "outgoing";
    rows.set(p.partner.id, { id: p.partner.id, name: p.partner.name, region: p.partner.region, logo: p.partner.logo, verified: p.partner.verified, status, ...stats(p.partner.id) });
  }
  // Hamkorliksiz (katalogdan to'g'ridan-to'g'ri) buyurtma bergan do'konlar.
  const others = [...allBy.keys()].filter((id) => !rows.has(id));
  if (others.length) {
    const users = await User.find({ _id: { $in: others } }, { name: 1, region: 1, logo: 1, verification: 1 }).lean();
    for (const u of users) rows.set(String(u._id), { id: String(u._id), name: u.name, region: u.region, logo: u.logo ?? "", verified: u.verification === "verified", status: "none", ...stats(String(u._id)) });
  }
  // So'rovlar birinchi, keyin davrdagi savdo bo'yicha.
  const rank: Record<ShopStatus, number> = { incoming: 0, active: 1, none: 2, outgoing: 3, rejected: 4 };
  return [...rows.values()].sort((a, b) => rank[a.status] - rank[b.status] || b.periodValue - a.periodValue || a.name.localeCompare(b.name));
}
