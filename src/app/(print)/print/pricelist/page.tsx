import { PrintBar } from "@/components/docs/PrintBar";
import { fmt, formatDateTime } from "@/i18n/format";
import { getDictionary, getLocale } from "@/i18n/server";
import { requireUser } from "@/lib/auth/guard";
import { CATEGORY_CODES, formatAmount } from "@/lib/catalog";
import { formatPhone } from "@/lib/phone";
import { getProfile } from "@/server/profile";
import { listSellerProducts } from "@/server/products";

export const metadata = { title: "Narxnoma" };

/**
 * Kompaniya narxnomasi: barcha faol mahsulotlar turkum bo'yicha — narx, aksiya, ulgurji narxlar, minimal buyurtma.
 * Chop etiladi yoki brauzerda "PDF sifatida saqlash" bilan do'konlarga yuboriladi. Barcha tariflarda.
 */
export default async function PriceListPage() {
  const user = await requireUser("seller");
  const locale = await getLocale();
  const t = getDictionary(locale);
  const [all, profile] = await Promise.all([listSellerProducts(user.id), getProfile(user.id)]);
  const products = all.filter((p) => !p.moderation.hidden);
  const units = t.units as Record<string, string>;
  const groups = CATEGORY_CODES.map((c) => ({ code: c, items: products.filter((p) => p.category === c).sort((a, b) => a.name.localeCompare(b.name, locale)) })).filter((g) => g.items.length);
  const pl = t.priceList;
  const contacts = [formatPhone(user.phone), profile?.profile.address, `${t.regions[user.region]}`].filter(Boolean).join(" · ");
  let n = 0;

  return (
    <>
      <PrintBar back="/products" />
      <article className="print-doc mx-auto flex max-w-[210mm] flex-col gap-5 px-[14mm] py-[12mm] shadow-sm">
        <header className="flex flex-col gap-1 border-b border-neutral-300 pb-3">
          <h1 className="text-[20px] font-bold">{user.name}</h1>
          <p className="text-[13px]">{contacts}</p>
          <p className="text-[15px] font-semibold">{fmt(pl.title, { date: formatDateTime(new Date().toISOString(), locale, false) })}</p>
          {profile?.profile.minOrderTotal ? <p className="text-[12px]">{fmt(pl.minOrderTotal, { sum: formatAmount(profile.profile.minOrderTotal) })}</p> : null}
        </header>

        {products.length === 0 ? (
          <p className="text-[14px]">{pl.empty}</p>
        ) : (
          <table className="w-full border-collapse text-[12.5px]">
            <thead>
              <tr className="bg-neutral-100 text-left">
                <th className="w-8 text-center">{t.docs.num}</th>
                <th>{t.docs.product}</th>
                <th className="w-16 text-center">{t.docs.unit}</th>
                <th className="w-24 text-right">{t.docs.price}</th>
                <th className="w-36">{pl.tiers}</th>
                <th className="w-20 text-right">{pl.minOrder}</th>
              </tr>
            </thead>
            {groups.map((g) => (
              <tbody key={g.code}>
                <tr>
                  <td colSpan={6} className="bg-neutral-50 font-semibold">
                    {t.categories[g.code]}
                  </td>
                </tr>
                {g.items.map((p) => {
                  n += 1;
                  const unit = units[p.unit] ?? p.unit;
                  return (
                    <tr key={p.id} className="break-inside-avoid">
                      <td className="text-center">{n}</td>
                      <td>
                        {p.name}
                        {p.packSize > 1 && <span className="text-neutral-500"> · {fmt(pl.pack, { n: p.packSize })}</span>}
                        {p.stock < p.minOrder && <span className="text-neutral-500"> · {pl.outOfStock}</span>}
                      </td>
                      <td className="text-center">{unit}</td>
                      <td className="text-right tabular-nums">
                        {p.sale ? (
                          <>
                            <b>{formatAmount(p.sale.price)}</b>
                            <br />
                            <s className="text-neutral-500">{formatAmount(p.price)}</s>
                          </>
                        ) : (
                          formatAmount(p.price)
                        )}
                      </td>
                      <td className="text-[11.5px]">{p.priceTiers.length ? p.priceTiers.map((tier) => fmt(pl.tier, { min: tier.min, unit, price: formatAmount(tier.price) })).join("; ") : "—"}</td>
                      <td className="text-right tabular-nums">
                        {p.minOrder} {unit}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            ))}
          </table>
        )}

        <footer className="mt-2 flex flex-col gap-1 border-t border-neutral-300 pt-3 text-[11.5px] text-neutral-600">
          <p>{pl.note}</p>
          <p>{pl.order}</p>
        </footer>
      </article>
    </>
  );
}
