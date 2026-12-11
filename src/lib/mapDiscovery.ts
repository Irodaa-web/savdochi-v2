/**
 * Xaritada yangi do'konlarni qidirish (kompaniyalar qo'shgan do'konlar, Google Maps / OpenStreetMap do'konlari).
 * Hozircha o'chiq: xaritada faqat platformadagi do'konlar (hamkorlar va hali hamkor bo'lmaganlar).
 * Yoqish — Vercel'da MAP_SHOP_DISCOVERY=1.
 */
export function mapDiscoveryEnabled(): boolean {
  return process.env.MAP_SHOP_DISCOVERY === "1";
}
