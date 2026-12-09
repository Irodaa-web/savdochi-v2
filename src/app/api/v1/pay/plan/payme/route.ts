import { NextResponse } from "next/server";
import { handlePlanPayme } from "@/server/planPay";

export const dynamic = "force-dynamic";

/**
 * Tarif to'lovlari uchun Payme Merchant API endpointi (platformaning o'z kassasi).
 * Payme Business kabinetida shu manzil ko'rsatiladi: <sayt>/api/v1/pay/plan/payme. Javob har doim HTTP 200.
 */
export async function POST(request: Request) {
  let body: unknown = null;
  try {
    body = await request.json();
  } catch {
    body = null;
  }
  return NextResponse.json(await handlePlanPayme(request.headers.get("authorization"), body));
}
