import { ShopsMap } from "@/components/map/ShopsMap";
import { PageTitle } from "@/components/ui/Card";
import { getDictionary, getLocale } from "@/i18n/server";
import { requireUser } from "@/lib/auth/guard";
import { shopsForMap } from "@/server/shopsMap";

export const metadata = { title: "Do'konlar xaritasi" };

/** Kompaniya: do'konlar xaritasi — platformadagi do'konlar va OpenStreetMap'dagi do'konlar (yangi mijozlar topish). */
export default async function ShopsMapPage() {
  const user = await requireUser("seller");
  const t = getDictionary(await getLocale());
  const { shops, total } = await shopsForMap(user.id, user.demo);
  return (
    <section className="flex flex-col gap-5">
      <PageTitle lead={t.map.lead}>{t.map.title}</PageTitle>
      <ShopsMap shops={shops} total={total} companyLink={`/suppliers/${user.id}`} />
    </section>
  );
}
