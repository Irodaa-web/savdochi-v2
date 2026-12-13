import "server-only";
import { isValidObjectId } from "mongoose";
import { z } from "zod";
import { AppError } from "@/lib/api";
import type { SessionUser } from "@/lib/auth/session";
import { connectDb } from "@/lib/db";
import { hit } from "@/lib/rateLimit";
import { Conversation, Message } from "@/models/Chat";
import { Partnership } from "@/models/Partnership";
import { Product } from "@/models/Product";
import { User } from "@/models/User";
import { notify } from "./notify";

export const announceSchema = z.object({
  text: z.string().trim().min(3, "text").max(1000, "text"),
  productId: z.string().trim().optional().default(""),
});

/** Kuniga shuncha e'lon — do'konlar xabar oqimiga ko'milib qolmasin. */
export const ANNOUNCE_PER_DAY = 3;

/** E'londa biriktirish uchun kompaniyaning faol mahsulotlari (nomi bo'yicha). */
export async function announceProducts(sellerId: string): Promise<{ id: string; name: string }[]> {
  await connectDb();
  const rows = await Product.find({ seller: sellerId, active: true, hiddenByAdmin: { $ne: true } }, { name: 1 }).sort({ name: 1 }).limit(300).lean();
  return rows.map((r) => ({ id: String(r._id), name: r.name }));
}

/** Faol hamkor do'konlar soni (bloklanmaganlar). */
export async function activePartnerIds(sellerId: string): Promise<string[]> {
  await connectDb();
  const links = await Partnership.find({ seller: sellerId, status: "active" }, { buyer: 1 }).lean();
  const ok = await User.find({ _id: { $in: links.map((l) => l.buyer) }, role: "buyer", blocked: { $ne: true } }, { _id: 1 }).lean();
  return ok.map((u) => String(u._id));
}

/**
 * Kompaniya e'loni: bitta xabar barcha faol hamkor do'konlarga — har biri bilan chatga (mahsulot kartasi bilan bo'lishi
 * mumkin) va bildirishnoma (sayt, Telegram, telefon). Kuniga ANNOUNCE_PER_DAY tagacha.
 */
export async function announceToPartners(user: SessionUser, input: z.infer<typeof announceSchema>): Promise<{ sent: number }> {
  await connectDb();
  const buyers = await activePartnerIds(user.id);
  if (!buyers.length) throw new AppError("NOT_PARTNER");
  const product = input.productId && isValidObjectId(input.productId) ? await Product.findOne({ _id: input.productId, seller: user.id, active: true }, { _id: 1, name: 1 }).lean() : null;
  if (input.productId && !product) throw new AppError("NOT_FOUND");
  if (!(await hit(`announce:${user.id}`, ANNOUNCE_PER_DAY, 24 * 60 * 60 * 1000))) throw new AppError("TOO_MANY_ATTEMPTS");

  const now = new Date();
  const preview = input.text.slice(0, 140);
  const short = input.text.length > 120 ? `${input.text.slice(0, 117)}…` : input.text;
  for (const buyer of buyers) {
    const key = { seller: user.id, buyer };
    const conv = await Conversation.findOneAndUpdate(key, { $setOnInsert: { ...key, lastAt: now } }, { upsert: true, new: true }).lean();
    if (!conv) continue;
    await Message.create({ conversation: conv._id, sender: user.id, text: input.text, image: "", order: null, product: product?._id ?? null });
    await Conversation.updateOne({ _id: conv._id }, { $set: { lastText: preview, lastAt: now, readAtSeller: now }, $inc: { unreadBuyer: 1 } });
    await notify(buyer, "partnerAnnouncement", { company: user.name, text: short }, `/chat?c=${String(conv._id)}`);
  }
  return { sent: buyers.length };
}
