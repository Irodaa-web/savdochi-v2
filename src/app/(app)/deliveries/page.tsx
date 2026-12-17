import { DeliveriesMap } from "@/components/map/DeliveriesMap";
import { PageTitle } from "@/components/ui/Card";
import { getDictionary, getLocale } from "@/i18n/server";
import { requireUser } from "@/lib/auth/guard";
import { deliveryStops } from "@/server/deliveries";

export const metadata = { title: "Yetkazishlar" };

/** Kompaniya: yetkazilishi kerak bo'lgan buyurtmalar xaritada (bugun, ertaga, sanasiz) va taxminiy yo'nalish. */
export default async function DeliveriesPage() {
  const user = await requireUser("seller");
  const t = getDictionary(await getLocale());
  const { stops, today, tomorrow } = await deliveryStops(user.id);
  return (
    <section className="flex flex-col gap-5">
      <PageTitle lead={t.deliveries.lead}>{t.deliveries.title}</PageTitle>
      <DeliveriesMap stops={stops} today={today} tomorrow={tomorrow} yandexKey={process.env.YANDEX_MAPS_API_KEY?.trim() || null} />
    </section>
  );
}
