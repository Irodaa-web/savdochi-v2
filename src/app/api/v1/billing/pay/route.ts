import { ok } from "@/lib/api";
import { planPaySchema } from "@/lib/validation";
import { parseBody, withUser } from "@/server/handler";
import { startPlanPayment } from "@/server/planPay";

/** Kompaniya egasi tarifni onlayn to'laydi: `{ plan, months, provider }` → to'lov sahifasi manzili `{ url }`. */
export const POST = withUser("seller", async (user, request) => {
  const { plan, months, provider } = await parseBody(request, planPaySchema);
  const origin = process.env.APP_URL?.replace(/\/$/, "") || new URL(request.url).origin;
  return ok(await startPlanPayment(user, plan, months, provider, origin));
});
