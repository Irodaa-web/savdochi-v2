import "server-only";
import { connectDb } from "@/lib/db";
import type { RegionCode } from "@/lib/regions";
import { Partnership } from "@/models/Partnership";
import { User } from "@/models/User";

export type MapShop = {
  id: string;
  name: string;
  region: RegionCode;
  address: string;
  lat: number;
  lng: number;
  logo: string;
  verified: boolean;
  /** Shu kompaniya bilan hamkorlik: faol, so'rov (kim yuborgan) yoki yo'q. */
  status: "active" | "incoming" | "outgoing" | "none";
};

/**
 * Kompaniya uchun xaritadagi platforma do'konlari: manzili xaritada belgilangan, bloklanmagan do'konlar
 * va ular bilan hamkorlik holati. Sinov (demo) kompaniya faqat demo do'konlarni ko'radi va aksincha.
 */
export async function shopsForMap(sellerId: string, demo: boolean): Promise<{ shops: MapShop[]; total: number }> {
  await connectDb();
  const base = { role: "buyer", blocked: { $ne: true }, demo: demo ? true : { $ne: true } };
  const [rows, total] = await Promise.all([
    User.find({ ...base, "profile.lat": { $ne: null }, "profile.lng": { $ne: null } }, { name: 1, region: 1, verification: 1, logo: 1, "profile.address": 1, "profile.lat": 1, "profile.lng": 1 })
      .limit(5000)
      .lean(),
    User.countDocuments(base),
  ]);
  const links = await Partnership.find({ seller: sellerId, buyer: { $in: rows.map((r) => r._id) }, status: { $in: ["active", "pending"] } }, { buyer: 1, status: 1, requestedBy: 1 }).lean();
  const statusOf = new Map(links.map((l) => [String(l.buyer), l.status === "active" ? "active" : l.requestedBy === "buyer" ? "incoming" : "outgoing"] as const));
  const shops = rows.flatMap((r) => {
    const lat = r.profile?.lat;
    const lng = r.profile?.lng;
    if (typeof lat !== "number" || typeof lng !== "number") return [];
    return [
      {
        id: String(r._id),
        name: r.name,
        region: r.region,
        address: r.profile?.address ?? "",
        lat,
        lng,
        logo: r.logo ?? "",
        verified: r.verification === "verified",
        status: statusOf.get(String(r._id)) ?? "none",
      } satisfies MapShop,
    ];
  });
  return { shops, total };
}

/** Bosh sahifa kartasi uchun: platformadagi do'konlar soni va ulardan nechtasi xaritada belgilangan. */
export async function shopsMapStats(demo: boolean): Promise<{ total: number; mapped: number }> {
  await connectDb();
  const base = { role: "buyer", blocked: { $ne: true }, demo: demo ? true : { $ne: true } };
  const [total, mapped] = await Promise.all([User.countDocuments(base), User.countDocuments({ ...base, "profile.lat": { $ne: null }, "profile.lng": { $ne: null } })]);
  return { total, mapped };
}
