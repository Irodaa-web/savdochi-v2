import "server-only";
import { AppError } from "@/lib/api";
import type { SessionUser } from "@/lib/auth/session";
import { connectDb } from "@/lib/db";
import { planHas, PLANS, type PlanCode, type PlanFeature } from "@/lib/plans";
import { Product } from "@/models/Product";

/** Kompaniya tarifida shu imkoniyat yo'q bo'lsa — PLAN_FEATURE (402). Do'konlarga tegmaydi. */
export function requireFeature(user: Pick<SessionUser, "role" | "plan">, feature: PlanFeature): void {
  if (user.role === "seller" && !planHas(user.plan, feature)) throw new AppError("PLAN_FEATURE");
}

export type PlanUsage = { products: number };

/** Kompaniyaning hozirgi foydalanishi: faol mahsulotlar soni. */
export async function planUsage(sellerId: string): Promise<PlanUsage> {
  await connectDb();
  return { products: await Product.countDocuments({ seller: sellerId, active: true }) };
}

/** Yana `adding` ta mahsulot sig'adimi — sig'masa PLAN_LIMIT. */
export async function assertProductRoom(sellerId: string, plan: PlanCode, adding = 1): Promise<void> {
  const limit = PLANS[plan].products;
  if (limit === null) return;
  await connectDb();
  const count = await Product.countDocuments({ seller: sellerId, active: true });
  if (count + adding > limit) throw new AppError("PLAN_LIMIT");
}
