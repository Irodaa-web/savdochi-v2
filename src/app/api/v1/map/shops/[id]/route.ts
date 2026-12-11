import { ok } from "@/lib/api";
import { parseBody, withUser, type IdCtx } from "@/server/handler";
import { deleteShopLead, shopLeadSchema, updateShopLead } from "@/server/shopLeads";

/** Bazaga qo'shilgan do'konni tahrirlash — qo'shgan kompaniya yoki administrator. */
export const PATCH = withUser<IdCtx>("seller", async (user, request, { params }) => {
  const input = await parseBody(request, shopLeadSchema);
  return ok(await updateShopLead(user, (await params).id, input));
});

export const DELETE = withUser<IdCtx>("seller", async (user, _request, { params }) => {
  await deleteShopLead(user, (await params).id);
  return ok(null);
});
