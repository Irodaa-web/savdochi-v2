import { AppError, fail, ok } from "@/lib/api";
import { hit } from "@/lib/rateLimit";
import { parseBody, withUser } from "@/server/handler";
import { bboxSchema, createShopLead, listShopLeads, shopLeadSchema } from "@/server/shopLeads";

/** ?s=&w=&n=&e= — xaritaning ko'rinib turgan qismidagi bazaga qo'shilgan do'konlar. */
export const GET = withUser("seller", async (user, request) => {
  const params = Object.fromEntries(new URL(request.url).searchParams);
  const box = bboxSchema.safeParse(params);
  if (!box.success) throw new AppError("INVALID_INPUT");
  return ok(await listShopLeads(user, box.data));
});

/** { name, kind, phone?, address?, lat, lng } — do'konni bazaga qo'shish (kuniga 100 tagacha). */
export const POST = withUser("seller", async (user, request) => {
  const input = await parseBody(request, shopLeadSchema);
  if (!(await hit(`shoplead:${user.id}`, 100, 24 * 60 * 60 * 1000))) return fail("TOO_MANY_ATTEMPTS");
  return ok(await createShopLead(user, input), { status: 201 });
});
