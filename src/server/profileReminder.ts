import "server-only";
import { connectDb } from "@/lib/db";
import type { ProfileField } from "@/lib/notificationText";
import { User } from "@/models/User";
import { notify } from "./notify";

const EVERY_MS = 7 * 86_400_000;

/**
 * Kompaniya profili to'liq bo'lmasa — haftada ko'pi bilan bir marta bildirishnoma (sayt, Telegram, telefon):
 * qaysi maydonlar to'ldirilmagani bilan. Bosh sahifa ochilganda fonda chaqiriladi.
 */
export async function remindIncompleteProfile(companyId: string): Promise<void> {
  await connectDb();
  const u = await User.findById(companyId, { role: 1, demo: 1, profile: 1, profileReminderAt: 1 }).lean();
  if (!u || u.role !== "seller" || u.demo) return;
  if (u.profileReminderAt && Date.now() - new Date(u.profileReminderAt).getTime() < EVERY_MS) return;
  const p = u.profile ?? {};
  const missing: ProfileField[] = [];
  if (!p.address?.trim()) missing.push("address");
  if (!p.about?.trim()) missing.push("about");
  if (!(p.deliveryRegions?.length ?? 0)) missing.push("delivery");
  if (!(p.inn && p.bankName && p.bankAccount && p.mfo)) missing.push("requisites");
  if (!missing.length) return;
  // Avval belgilaymiz: bir vaqtda ochilgan ikki sahifa ikki marta yubormasin.
  const res = await User.updateOne(
    { _id: companyId, $or: [{ profileReminderAt: null }, { profileReminderAt: { $lt: new Date(Date.now() - EVERY_MS) } }] },
    { $set: { profileReminderAt: new Date() } },
  );
  if (res.modifiedCount === 1) await notify(companyId, "profileIncomplete", { missing: missing.join(",") }, "/profile");
}

/**
 * Do'kon xaritada belgilanmagan bo'lsa — haftada ko'pi bilan bir marta eslatma: kompaniyalar xaritasida
 * faqat joylashuvi belgilangan do'konlar ko'rinadi. Do'kon bosh sahifasi ochilganda fonda chaqiriladi.
 */
export async function remindMissingLocation(shopId: string): Promise<void> {
  await connectDb();
  const u = await User.findById(shopId, { role: 1, demo: 1, "profile.lat": 1, "profile.lng": 1, locationReminderAt: 1 }).lean();
  if (!u || u.role !== "buyer" || u.demo) return;
  if (typeof u.profile?.lat === "number" && typeof u.profile?.lng === "number") return;
  if (u.locationReminderAt && Date.now() - new Date(u.locationReminderAt).getTime() < EVERY_MS) return;
  const res = await User.updateOne(
    { _id: shopId, $or: [{ locationReminderAt: null }, { locationReminderAt: { $exists: false } }, { locationReminderAt: { $lt: new Date(Date.now() - EVERY_MS) } }] },
    { $set: { locationReminderAt: new Date() } },
  );
  if (res.modifiedCount === 1) await notify(shopId, "locationMissing", {}, "/profile#location");
}
