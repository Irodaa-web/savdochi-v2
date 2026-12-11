import { ShopsMap } from "@/components/map/ShopsMap";
import { PageTitle } from "@/components/ui/Card";
import { getDictionary, getLocale } from "@/i18n/server";
import { requireUser } from "@/lib/auth/guard";
import { mapDiscoveryEnabled } from "@/lib/mapDiscovery";
import { shopsForMap } from "@/server/shopsMap";

export const metadata = { title: "Do'konlar xaritasi" };

/**
 * Kompaniya: do'konlar xaritasi — platformadagi do'konlar, kompaniyalar qo'shgan do'konlar va Google Maps
 * (GOOGLE_MAPS_API_KEY sozlangan bo'lsa) yoki OpenStreetMap do'konlari — yangi mijozlar topish uchun.
 * Kalit brauzerga beriladi: Google Cloud'da u faqat sayt manzili (HTTP referrer) bilan cheklangan bo'lishi kerak.
 */
export default async function ShopsMapPage() {
  const user = await requireUser("seller");
  const t = getDictionary(await getLocale());
  const { shops, total } = await shopsForMap(user.id, user.demo);
  const discovery = mapDiscoveryEnabled();
  return (
    <section className="flex flex-col gap-5">
      <PageTitle lead={discovery ? t.map.lead : t.map.leadPlatform}>{t.map.title}</PageTitle>
      <ShopsMap shops={shops} total={total} companyLink={`/suppliers/${user.id}`} discovery={discovery} googleKey={discovery ? process.env.GOOGLE_MAPS_API_KEY?.trim() || null : null} />
    </section>
  );
}
