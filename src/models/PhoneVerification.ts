import mongoose, { Schema, type Model } from "mongoose";

/**
 * Telefon raqamini Telegram orqali tasdiqlash (ro'yxatdan o'tishda). _id — brauzerdagi maxfiy kalit (nonce).
 * Bot "/start reg_<kalit>" olganda chat bog'lanadi; foydalanuvchi o'z kontaktini yuborsa va raqam mos kelsa — verifiedAt.
 * Ro'yxatdan o'tish shu kalit bilan bir marta ishlatiladi va yozuv o'chadi; eskirganlari MongoDB TTL bilan o'chadi.
 */
export interface PhoneVerificationDoc {
  _id: string;
  phone: string;
  chatId: number | null;
  verifiedAt: Date | null;
  expiresAt: Date;
}

const schema = new Schema<PhoneVerificationDoc>(
  {
    _id: { type: String, required: true },
    phone: { type: String, required: true, index: true },
    chatId: { type: Number, default: null, index: true },
    verifiedAt: { type: Date, default: null },
    expiresAt: { type: Date, required: true },
  },
  { versionKey: false },
);
schema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export const PhoneVerification: Model<PhoneVerificationDoc> =
  (mongoose.models.PhoneVerification as Model<PhoneVerificationDoc>) ?? mongoose.model<PhoneVerificationDoc>("PhoneVerification", schema);
