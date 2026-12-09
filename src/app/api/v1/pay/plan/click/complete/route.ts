import { NextResponse } from "next/server";
import { handlePlanClick } from "@/server/planPay";

export const dynamic = "force-dynamic";

/** Tarif to'lovlari uchun Click SHOP API: complete (action=1). Click so'rovni application/x-www-form-urlencoded ko'rinishida yuboradi. */
export async function POST(request: Request) {
  const fields: Record<string, string> = {};
  try {
    const form = await request.formData();
    form.forEach((v, k) => (fields[k] = String(v)));
  } catch {
    // bo'sh yoki noto'g'ri tana — -8 qaytadi
  }
  return NextResponse.json(await handlePlanClick("1", fields));
}
