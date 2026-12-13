import { ok } from "@/lib/api";
import { announceSchema, announceToPartners } from "@/server/announce";
import { parseBody, withUser } from "@/server/handler";

/** { text, productId? } — e'lonni barcha faol hamkor do'konlarga yuborish (chat + bildirishnoma). */
export const POST = withUser("seller", async (user, request) => {
  const input = await parseBody(request, announceSchema);
  return ok(await announceToPartners(user, input));
});
