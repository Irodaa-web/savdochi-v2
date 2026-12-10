import { ok } from "@/lib/api";
import { withUser } from "@/server/handler";
import { sellerCartShops } from "@/server/products";

/** Kompaniya: mahsulotlari savatida turgan do'konlar. `?product=` — faqat shu mahsulot. */
export const GET = withUser("seller", async (user, request) => {
  const product = new URL(request.url).searchParams.get("product") ?? undefined;
  return ok(await sellerCartShops(user.id, product));
});
