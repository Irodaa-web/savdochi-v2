import "server-only";
import { isValidObjectId, Types, type FilterQuery } from "mongoose";
import { AppError } from "@/lib/api";
import { connectDb } from "@/lib/db";
import { activeSalePrice, CATEGORY_CODES, saleDay, salePercent, type CategoryCode, type PriceTier, type UnitCode } from "@/lib/catalog";
import { effectivePlan } from "@/lib/plans";
import type { RegionCode } from "@/lib/regions";
import type { ProductInput } from "@/lib/validation";
import { notify } from "@/server/notify";
import { ratingsFor, type Rating } from "@/server/reviews";
import { Cart } from "@/models/Cart";
import { Order } from "@/models/Order";
import { Partnership } from "@/models/Partnership";
import { Product, type ProductDoc } from "@/models/Product";
import { User } from "@/models/User";

/** Mijozga yuboriladigan mahsulot ko'rinishi (Mongo obyektlarisiz). */
export type ProductView = {
  id: string;
  name: string;
  category: CategoryCode;
  unit: UnitCode;
  price: number;
  priceTiers: PriceTier[];
  /** Amaldagi aksiya (muddati o'tganlari ko'rsatilmaydi). */
  sale: { price: number; until: string; percent: number } | null;
  /** Administrator yashirgan bo'lsa — sababi bilan (katalogda ko'rinmaydi). */
  moderation: { hidden: boolean; note: string };
  minOrder: number;
  stock: number;
  packSize: number;
  description: string;
  images: string[];
  active: boolean;
  seller: { id: string; name: string; region: RegionCode; verified: boolean; logo: string; demo: boolean };
};

type SellerInfo = { _id: unknown; name: string; region: RegionCode; verification: string; demo?: boolean; role?: string; plan?: string; subscriptionUntil?: Date | null; logo?: string; banner?: string };

/**
 * Sota oladigan kompaniya: administrator tasdiqlagan, bloklanmagan, yashirilmagan va demo emas.
 * Tarif sotishni to'xtatmaydi — Bepul tarif ham sotadi (faqat chegara va imkoniyatlar kamroq).
 * Tasdiqlanmagan (yangi, tekshiruvdagi yoki rad etilgan) kompaniya katalogda ko'rinmaydi va buyurtma olmaydi.
 */
export function sellingFilter(demo = false): Record<string, unknown> {
  // Sinov muhiti: demo do'kon faqat demo kompaniyalarni ko'radi, haqiqiy foydalanuvchilar esa ularni ko'rmaydi.
  if (demo) return { role: "seller", demo: true, blocked: { $ne: true }, hidden: { $ne: true } };
  return { role: "seller", verification: "verified", blocked: { $ne: true }, hidden: { $ne: true }, demo: { $ne: true } };
}

/** Foydalanuvchi sinov (demo) hisobimi — savat va katalog qaysi kompaniyalarni ko'rsatishini belgilaydi. */
export async function isDemoUser(userId: unknown): Promise<boolean> {
  if (!isValidObjectId(userId)) return false;
  await connectDb();
  return Boolean(await User.exists({ _id: userId, demo: true }));
}

/** Kompaniya hozir sota oladimi (savatga qo'shishda — keshsiz, aniq tekshiruv). */
export async function sellerCanSell(sellerId: unknown, demo = false): Promise<boolean> {
  return Boolean(await User.exists({ _id: sellerId, ...sellingFilter(demo) }));
}

/**
 * Katalog uchun sota oladigan kompaniyalar ro'yxati — server xotirasida 60 soniya saqlanadi.
 * Ruxsat ro'yxati: yangi ro'yxatdan o'tgan kompaniya keshda yo'q, demak avtomatik yashirin qoladi.
 */
type SellingCache = { at: number; ids: unknown[]; premium: unknown[] };
const sellingCache: { real: SellingCache | null; demo: SellingCache | null } = { real: null, demo: null };
/** Admin kompaniya holatini yoki tarifini o'zgartirganda — katalog darhol yangilansin. */
export function forgetHiddenSellers(): void {
  sellingCache.real = null;
  sellingCache.demo = null;
}
/** ids — sota oladiganlar; premium — ulardan Premium tarifdagilari (katalogda birinchi chiqadi). */
async function sellingSellers(demo = false): Promise<{ ids: unknown[]; premium: unknown[] }> {
  const key = demo ? "demo" : "real";
  const hit = sellingCache[key];
  if (hit && Date.now() - hit.at < 60_000) return hit;
  const rows = await User.find(sellingFilter(demo), { _id: 1, role: 1, plan: 1, subscriptionUntil: 1 }).lean();
  const fresh = { at: Date.now(), ids: rows.map((r) => r._id), premium: rows.filter((r) => effectivePlan(r) === "premium").map((r) => r._id) };
  sellingCache[key] = fresh;
  return fresh;
}

function saleOf(p: ProductDoc): ProductView["sale"] {
  const price = activeSalePrice(p);
  return price == null ? null : { price, until: new Date(p.saleUntil!).toISOString(), percent: salePercent(p.price, price) };
}

function toView(p: ProductDoc, seller: SellerInfo | undefined): ProductView {
  return {
    id: String(p._id),
    name: p.name,
    category: p.category,
    unit: p.unit,
    price: p.price,
    priceTiers: (p.priceTiers ?? []).map((t) => ({ min: t.min, price: t.price })),
    sale: saleOf(p),
    moderation: { hidden: Boolean(p.hiddenByAdmin), note: p.hiddenByAdmin ? (p.adminNote ?? "") : "" },
    minOrder: p.minOrder,
    stock: p.stock,
    packSize: p.packSize,
    description: p.description,
    images: p.images ?? [],
    active: p.active,
    seller: {
      id: String(p.seller),
      name: seller?.name ?? "—",
      region: seller?.region ?? "tashkent_city",
      verified: seller?.verification === "verified",
      logo: seller?.logo ?? "",
      demo: Boolean(seller?.demo),
    },
  };
}

async function withSellers(products: ProductDoc[]): Promise<ProductView[]> {
  const ids = [...new Set(products.map((p) => String(p.seller)))];
  const sellers = await User.find({ _id: { $in: ids } }, { name: 1, region: 1, verification: 1, demo: 1, logo: 1 }).lean<SellerInfo[]>();
  const byId = new Map(sellers.map((s) => [String(s._id), s]));
  return products.map((p) => toView(p, byId.get(String(p.seller))));
}

export type CatalogSort = "new" | "cheap" | "expensive";
/** demo — sinov hisobi so'rayapti: faqat demo kompaniyalar mahsulotlari. */
export type CatalogQuery = { demo?: boolean; q?: string; category?: CategoryCode; seller?: string; page?: number; ids?: string[]; sort?: CatalogSort; inStock?: boolean; onSale?: boolean };
const SORTS: Record<CatalogSort, Record<string, 1 | -1>> = { new: { createdAt: -1 }, cheap: { price: 1, createdAt: -1 }, expensive: { price: -1, createdAt: -1 } };
export const PAGE_SIZE = 24;

/** Katalog: faqat faol mahsulotlar, bloklanmagan sotuvchilardan. */
export async function listCatalog(query: CatalogQuery): Promise<{ items: ProductView[]; total: number; page: number; pages: number }> {
  await connectDb();
  // Katalog: faol va administrator yashirmagan mahsulotlar.
  const filter: FilterQuery<ProductDoc> = { active: true, hiddenByAdmin: { $ne: true } };
  if (query.category) filter.category = query.category;
  if (query.seller && isValidObjectId(query.seller)) filter.seller = query.seller;
  if (query.ids) filter._id = { $in: query.ids.filter((id) => isValidObjectId(id)) };
  const q = query.q?.trim();
  if (q) {
    const escaped = q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").slice(0, 80);
    filter.name = { $regex: escaped, $options: "i" };
  }
  // Faqat mavjudlari: qoldiq kamida bitta minimal buyurtmaga yetadi.
  if (query.inStock) filter.$expr = { $gte: ["$stock", "$minOrder"] };
  // Faqat amaldagi aksiyalar.
  if (query.onSale) Object.assign(filter, { salePrice: { $ne: null }, saleUntil: { $gt: new Date() } });
  const selling = await sellingSellers(query.demo);
  filter.seller = { ...(filter.seller ? { $eq: filter.seller } : {}), $in: selling.ids };

  const page = Math.max(1, query.page ?? 1);
  const sort = query.sort ?? "new";
  // Standart tartibda Premium kompaniyalar mahsulotlari birinchi (tarif imkoniyati), keyin — yangilari.
  const boost = sort === "new" && selling.premium.length > 0;
  const [docs, total] = await Promise.all([
    boost
      ? Product.aggregate<ProductDoc>([
          { $match: Product.find().cast(Product, filter) },
          { $addFields: { _boost: { $cond: [{ $in: ["$seller", selling.premium] }, 1, 0] } } },
          { $sort: { _boost: -1, ...SORTS.new } },
          { $skip: (page - 1) * PAGE_SIZE },
          { $limit: PAGE_SIZE },
          { $project: { _boost: 0 } },
        ])
      : Product.find(filter)
          .sort(SORTS[sort])
          .skip((page - 1) * PAGE_SIZE)
          .limit(PAGE_SIZE)
          .lean<ProductDoc[]>(),
    Product.countDocuments(filter),
  ]);
  return { items: await withSellers(docs), total, page, pages: Math.max(1, Math.ceil(total / PAGE_SIZE)) };
}

/** Katalogdagi faol mahsulotlar soni kategoriyalar bo'yicha (bloklangan / obunasi tugagan kompaniyalarsiz). */
export async function categoryCounts(demo = false): Promise<Record<CategoryCode, number>> {
  await connectDb();
  const match: Record<string, unknown> = { active: true, hiddenByAdmin: { $ne: true }, seller: { $in: (await sellingSellers(demo)).ids } };
  const rows = await Product.aggregate<{ _id: CategoryCode; n: number }>([{ $match: match }, { $group: { _id: "$category", n: { $sum: 1 } } }]);
  const counts = Object.fromEntries(CATEGORY_CODES.map((c) => [c, 0])) as Record<CategoryCode, number>;
  for (const row of rows) if (row._id in counts) counts[row._id] = row.n;
  return counts;
}

export async function getProduct(id: string): Promise<ProductView | null> {
  if (!isValidObjectId(id)) return null;
  await connectDb();
  const doc = await Product.findById(id).lean<ProductDoc>();
  if (!doc) return null;
  const [view] = await withSellers([doc]);
  return view ?? null;
}

/** Mahsulot sahifasini kim ko'radi: egasi va administrator — doim; boshqalar — sotuvdagi va o'z muhitidagi (demo/haqiqiy) bo'lsa. */
export function productVisibleTo(p: ProductView, viewer: { id: string; isAdmin: boolean; demo: boolean }): boolean {
  if (p.seller.id === viewer.id || viewer.isAdmin) return true;
  return !p.moderation.hidden && p.seller.verified && p.seller.demo === viewer.demo;
}

export async function listSellerProducts(sellerId: string): Promise<ProductView[]> {
  await connectDb();
  const docs = await Product.find({ seller: sellerId, active: true }).sort({ updatedAt: -1 }).lean<ProductDoc[]>();
  return withSellers(docs);
}

export async function createProduct(sellerId: string, input: ProductInput): Promise<ProductView> {
  await connectDb();
  const doc = await Product.create({ ...input, seller: sellerId });
  const [view] = await withSellers([doc.toObject() as ProductDoc]);
  await announceSale(view!, null);
  return view!;
}

/**
 * Yangi aksiya (yoki narxi/muddati o'zgargan aksiya) — faol hamkor do'konlarga bildirishnoma.
 * Ko'p hamkorli kompaniyada ham so'rov tez qaytsin: xabarlar parallel yuboriladi.
 */
async function announceSale(view: ProductView, before: ProductView["sale"]): Promise<void> {
  const sale = view.sale;
  if (!sale || (before && before.price === sale.price && before.until === sale.until)) return;
  const partners = await Partnership.find({ seller: view.seller.id, status: "active" }, { buyer: 1 }).lean();
  await Promise.all(
    partners.map((p) =>
      notify(p.buyer, "partnerSale", { seller: view.seller.name, product: view.name, percent: sale.percent, price: sale.price, until: saleDay(sale.until) }, `/catalog/${view.id}`),
    ),
  );
}

/** Faqat egasi o'zgartira oladi. Topilmasa yoki egasi boshqa bo'lsa — null. */
/** allowSale — tarifda aksiya bormi: yo'q bo'lsa yangi aksiya qo'yib/o'zgartirib bo'lmaydi (olib tashlash mumkin). */
export async function updateProduct(sellerId: string, id: string, input: ProductInput, allowSale = true): Promise<ProductView | null> {
  if (!isValidObjectId(id)) return null;
  await connectDb();
  const prev = await Product.findOne({ _id: id, seller: sellerId, active: true }).lean<ProductDoc>();
  if (!prev) return null;
  const time = (d: unknown) => (d ? new Date(d as string).getTime() : null);
  const saleChanged = input.salePrice != null && (input.salePrice !== (prev.salePrice ?? null) || time(input.saleUntil) !== time(prev.saleUntil));
  if (saleChanged && !allowSale) throw new AppError("PLAN_FEATURE");
  const doc = await Product.findOneAndUpdate({ _id: id, seller: sellerId, active: true }, { $set: input }, { new: true, runValidators: true }).lean<ProductDoc>();
  if (!doc) return null;
  const [view] = await withSellers([doc]);
  if (view) await announceSale(view, saleOf(prev));
  return view ?? null;
}

/** O'chirish o'rniga arxivlash: eski buyurtmalar mahsulotni ko'rsata oladi. */
export async function archiveProduct(sellerId: string, id: string): Promise<boolean> {
  if (!isValidObjectId(id)) return false;
  await connectDb();
  const res = await Product.updateOne({ _id: id, seller: sellerId, active: true }, { $set: { active: false } });
  return res.modifiedCount === 1;
}

/** Do'kon saqlagan mahsulotlar. */
export async function listFavorites(buyerId: string): Promise<ProductView[]> {
  await connectDb();
  const u = await User.findById(buyerId, { favorites: 1, demo: 1 }).lean();
  const ids = (u?.favorites ?? []).map(String);
  if (!ids.length) return [];
  return (await listCatalog({ ids, page: 1, demo: Boolean(u?.demo) })).items;
}

export async function toggleFavorite(buyerId: string, productId: string): Promise<boolean> {
  if (!isValidObjectId(productId)) return false;
  await connectDb();
  const u = await User.findById(buyerId, { favorites: 1 });
  if (!u) return false;
  const has = u.favorites.some((f) => String(f) === productId);
  await User.updateOne({ _id: buyerId }, has ? { $pull: { favorites: productId } } : { $addToSet: { favorites: productId } });
  return !has;
}

export async function isFavorite(buyerId: string, productId: string): Promise<boolean> {
  if (!isValidObjectId(productId)) return false;
  await connectDb();
  return (await User.countDocuments({ _id: buyerId, favorites: productId })) > 0;
}

/** Katalogni bitta sotuvchi bo'yicha ko'rsatganda sarlavha uchun. */
export async function getProductSeller(sellerId: string): Promise<string | null> {
  if (!isValidObjectId(sellerId)) return null;
  await connectDb();
  const seller = await User.findOne({ _id: sellerId, role: "seller" }, { name: 1 }).lean<{ name: string }>();
  return seller?.name ?? null;
}

export type SupplierView = { id: string; name: string; region: RegionCode; verified: boolean; premium: boolean; logo: string; banner: string; productCount: number; rating: Rating };

export type SupplierQuery = { region?: RegionCode; q?: string; demo?: boolean };

/** Kompaniyalar ro'yxati va qidiruvi: nomi bo'yicha (?q=) va viloyat bo'yicha (?region=). */
export async function listSuppliers(query: SupplierQuery = {}): Promise<SupplierView[]> {
  await connectDb();
  const filter: Record<string, unknown> = sellingFilter(query.demo);
  const and: Record<string, unknown>[] = [];
  // Viloyat: kompaniya shu yerda joylashgan yoki shu yerga yetkazib beradi.
  if (query.region) and.push({ $or: [{ region: query.region }, { "profile.deliveryRegions": query.region }] });
  const q = query.q?.trim();
  if (q) and.push({ name: { $regex: q.slice(0, 80).replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), $options: "i" } });
  if (and.length) filter.$and = and;
  const found = await User.find(filter, { name: 1, region: 1, verification: 1, role: 1, plan: 1, subscriptionUntil: 1, logo: 1, banner: 1 }).sort({ name: 1 }).limit(200).lean<SellerInfo[]>();
  // Premium kompaniyalar ro'yxatda birinchi (tartib barqaror: keyin — nomi bo'yicha).
  const sellers = [...found.filter((s) => effectivePlan(s) === "premium"), ...found.filter((s) => effectivePlan(s) !== "premium")];
  const [counts, ratings] = await Promise.all([
    Product.aggregate<{ _id: unknown; n: number }>([{ $match: { active: true, hiddenByAdmin: { $ne: true }, seller: { $in: sellers.map((s) => s._id) } } }, { $group: { _id: "$seller", n: { $sum: 1 } } }]),
    ratingsFor(sellers.map((s) => String(s._id))),
  ]);
  const countBy = new Map(counts.map((c) => [String(c._id), c.n]));
  return sellers.map((s) => ({
    id: String(s._id),
    name: s.name,
    region: s.region,
    verified: s.verification === "verified",
    premium: effectivePlan(s) === "premium",
    logo: s.logo ?? "",
    banner: s.banner ?? "",
    productCount: countBy.get(String(s._id)) ?? 0,
    rating: ratings.get(String(s._id)) ?? { average: 0, count: 0 },
  }));
}

export type RankedProduct = { product: ProductView; value: number };

/**
 * Kompaniyaning eng yaxshi mahsulotlari:
 * - bestSelling — bekor qilinmagan buyurtmalardagi jami sotilgan miqdor bo'yicha;
 * - popular — nechta do'kon tanlagan: buyurtma qilgan yoki saqlagan (sevimlilar) do'konlar soni bo'yicha.
 * Bazaga 2 bosqichda: uchta agregatsiya parallel, keyin ikkala ro'yxat uchun bitta katalog so'rovi
 * (u faqat faol mahsulotlarni qaytaradi — arxivlanganlar shu yerda tushib qoladi).
 */
export async function getSellerHighlights(sellerId: string, limit = 4): Promise<{ bestSelling: RankedProduct[]; popular: RankedProduct[] }> {
  if (!isValidObjectId(sellerId)) return { bestSelling: [], popular: [] };
  await connectDb();
  const seller = new Types.ObjectId(sellerId);
  // Arxivlangan mahsulotlar keyin chiqarib tashlanadi — zaxira bilan olinadi.
  const take = limit * 3;

  const [sold, buyers, saved] = await Promise.all([
    Order.aggregate<{ _id: Types.ObjectId; value: number }>([
      { $match: { seller, status: { $ne: "cancelled" } } },
      { $unwind: "$items" },
      { $group: { _id: "$items.product", value: { $sum: "$items.quantity" } } },
      { $sort: { value: -1 } },
      { $limit: take },
    ]),
    Order.aggregate<{ _id: { product: Types.ObjectId; buyer: Types.ObjectId } }>([
      { $match: { seller, status: { $ne: "cancelled" } } },
      { $unwind: "$items" },
      { $group: { _id: { product: "$items.product", buyer: "$buyer" } } },
    ]),
    User.aggregate<{ _id: { product: Types.ObjectId; buyer: Types.ObjectId } }>([
      { $match: { role: "buyer", "favorites.0": { $exists: true } } },
      { $unwind: "$favorites" },
      { $lookup: { from: Product.collection.name, localField: "favorites", foreignField: "_id", pipeline: [{ $match: { seller } }, { $project: { _id: 1 } }], as: "p" } },
      { $match: { "p.0": { $exists: true } } },
      { $group: { _id: { product: "$favorites", buyer: "$_id" } } },
    ]),
  ]);

  // Bir do'kon ham buyurtma qilib, ham saqlagan bo'lsa — bir marta sanaladi.
  const shops = new Map<string, Set<string>>();
  for (const { _id } of [...buyers, ...saved]) {
    const key = String(_id.product);
    if (!shops.has(key)) shops.set(key, new Set());
    shops.get(key)!.add(String(_id.buyer));
  }
  const popularRows = [...shops.entries()]
    .map(([id, set]) => ({ id, value: set.size }))
    .sort((a, b) => b.value - a.value)
    .slice(0, take);
  const soldRows = sold.map((r) => ({ id: String(r._id), value: r.value }));

  const ids = [...new Set([...soldRows, ...popularRows].map((r) => r.id))];
  if (!ids.length) return { bestSelling: [], popular: [] };
  // Demo kompaniya sahifasi ham o'z (demo) katalogidan to'ladi.
  const { items } = await listCatalog({ ids, seller: sellerId, page: 1, demo: await isDemoUser(sellerId) });
  const byId = new Map(items.map((p) => [p.id, p]));
  const rank = (rows: { id: string; value: number }[]) =>
    rows.flatMap((r) => {
      const product = byId.get(r.id);
      return product ? [{ product, value: r.value }] : [];
    }).slice(0, limit);
  return { bestSelling: rank(soldRows), popular: rank(popularRows) };
}

export type CartStat = { shops: number; quantity: number };

/**
 * Sotuvchi mahsulotlari nechta do'kon savatida turibdi (hali buyurtma qilinmagan).
 * Bloklangan do'konlar hisobga olinmaydi.
 * byProduct: productId → { shops, quantity }; shops — kamida bitta mahsuloti savatda turgan do'konlar soni.
 */
export async function cartStatsForSeller(sellerId: string): Promise<{ byProduct: Map<string, CartStat>; shops: number }> {
  const empty = { byProduct: new Map<string, CartStat>(), shops: 0 };
  if (!isValidObjectId(sellerId)) return empty;
  await connectDb();
  const [products, blockedUsers] = await Promise.all([Product.find({ seller: sellerId, active: true }, { _id: 1 }).lean(), User.find({ role: "buyer", blocked: true }, { _id: 1 }).lean()]);
  const productIds = products.map((p) => p._id);
  if (!productIds.length) return empty;
  const blocked = blockedUsers.map((u) => u._id);
  const match = { "items.product": { $in: productIds }, ...(blocked.length ? { buyer: { $nin: blocked } } : {}) };
  const [rows, buyers] = await Promise.all([
    Cart.aggregate<{ _id: Types.ObjectId; shops: number; quantity: number }>([
      { $match: match },
      { $unwind: "$items" },
      { $match: { "items.product": { $in: productIds } } },
      { $group: { _id: "$items.product", buyers: { $addToSet: "$buyer" }, quantity: { $sum: "$items.quantity" } } },
      { $project: { shops: { $size: "$buyers" }, quantity: 1 } },
    ]),
    Cart.distinct("buyer", match),
  ]);
  return { byProduct: new Map(rows.map((r) => [String(r._id), { shops: r.shops, quantity: r.quantity }])), shops: buyers.length };
}

export type CartShop = { id: string; name: string; logo: string; region: RegionCode; items: { productId: string; name: string; quantity: number; unit: string }[]; updatedAt: string };

/**
 * Kompaniya mahsulotlari qaysi do'konlar savatida turibdi (hali buyurtma qilinmagan): do'kon va undagi mahsulotlar.
 * productId berilsa — faqat shu mahsulot. Bloklangan do'konlar ko'rsatilmaydi. Do'kon bilan bog'lanish uchun.
 */
export async function sellerCartShops(sellerId: string, productId?: string): Promise<CartShop[]> {
  if (!isValidObjectId(sellerId) || (productId && !isValidObjectId(productId))) return [];
  await connectDb();
  const products = await Product.find({ seller: sellerId, active: true, ...(productId ? { _id: productId } : {}) }, { name: 1, unit: 1 }).lean();
  if (!products.length) return [];
  const byId = new Map(products.map((p) => [String(p._id), p]));
  const carts = await Cart.find({ "items.product": { $in: products.map((p) => p._id) } }, { buyer: 1, items: 1, updatedAt: 1 }).sort({ updatedAt: -1 }).limit(200).lean();
  const buyers = await User.find({ _id: { $in: carts.map((c) => c.buyer) }, blocked: { $ne: true } }, { name: 1, logo: 1, region: 1 }).lean();
  const buyerBy = new Map(buyers.map((b) => [String(b._id), b]));
  return carts.flatMap((c) => {
    const b = buyerBy.get(String(c.buyer));
    if (!b) return [];
    const items = c.items.flatMap((i) => {
      const p = byId.get(String(i.product));
      return p ? [{ productId: String(p._id), name: p.name, quantity: i.quantity, unit: p.unit }] : [];
    });
    return items.length ? [{ id: String(b._id), name: b.name, logo: b.logo ?? "", region: b.region, items, updatedAt: new Date(c.updatedAt).toISOString() }] : [];
  });
}
