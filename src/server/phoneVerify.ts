import "server-only";
import { randomBytes } from "node:crypto";
import { connectDb } from "@/lib/db";
import { PhoneVerification } from "@/models/PhoneVerification";

/** Telegram orqali tasdiqlash uchun vaqt: havolani ochib, raqamni yuborishga yetadi. */
export const PHONE_VERIFY_TTL_MS = 15 * 60 * 1000;

/** Yangi tasdiqlash: brauzerga beriladigan maxfiy kalit (Telegram "start" parametriga sig'adi: reg_ + 32 belgi). */
export async function startPhoneVerification(phone: string): Promise<string> {
  await connectDb();
  const nonce = randomBytes(24).toString("base64url");
  await PhoneVerification.create({ _id: nonce, phone, expiresAt: new Date(Date.now() + PHONE_VERIFY_TTL_MS) });
  return nonce;
}

export async function phoneVerificationState(nonce: string): Promise<"pending" | "verified" | "expired"> {
  await connectDb();
  const v = await PhoneVerification.findById(nonce, { verifiedAt: 1, expiresAt: 1 }).lean();
  if (!v || v.expiresAt.getTime() < Date.now()) return "expired";
  return v.verifiedAt ? "verified" : "pending";
}

/** Ro'yxatdan o'tishda: shu raqam uchun tasdiqlangan kalitni bir marta ishlatadi (yozuv o'chadi). */
export async function consumePhoneVerification(nonce: string, phone: string): Promise<boolean> {
  await connectDb();
  return Boolean(await PhoneVerification.findOneAndDelete({ _id: nonce, phone, verifiedAt: { $ne: null }, expiresAt: { $gt: new Date() } }).lean());
}

/** Bot: "/start reg_<kalit>" — chatni tasdiqlashga bog'laydi. Kalit topilmasa yoki eskirgan bo'lsa — false. */
export async function attachVerificationChat(nonce: string, chatId: number): Promise<boolean> {
  await connectDb();
  const res = await PhoneVerification.updateOne({ _id: nonce, verifiedAt: null, expiresAt: { $gt: new Date() } }, { $set: { chatId } });
  return res.matchedCount === 1;
}

/**
 * Bot: foydalanuvchi o'z kontaktini yubordi. Shu chatdagi kutilayotgan tasdiqlash bo'lmasa — null (parolni tiklash oqimi).
 * Raqam mos kelsa — tasdiqlanadi.
 */
export async function confirmVerificationContact(chatId: number, phone: string | null): Promise<null | "ok" | "mismatch"> {
  await connectDb();
  const pending = await PhoneVerification.findOne({ chatId, verifiedAt: null, expiresAt: { $gt: new Date() } }).sort({ expiresAt: -1 }).lean();
  if (!pending) return null;
  if (!phone || phone !== pending.phone) return "mismatch";
  await PhoneVerification.updateOne({ _id: pending._id }, { $set: { verifiedAt: new Date() } });
  return "ok";
}
