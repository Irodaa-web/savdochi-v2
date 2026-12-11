import "server-only";
import { isValidObjectId } from "mongoose";
import type { z } from "zod";
import { AppError } from "@/lib/api";
import type { SessionUser } from "@/lib/auth/session";
import { connectDb } from "@/lib/db";
import { bboxSchema, type ShopKind, type ShopLeadInput, type ShopLeadView } from "@/lib/shopLeads";
import { ShopLead } from "@/models/ShopLead";

export { bboxSchema, shopLeadSchema, type ShopLeadView } from "@/lib/shopLeads";

type LeadRow = { _id: unknown; name: string; kind: ShopKind; phone: string; address: string; lat: number; lng: number; addedBy: unknown; createdAt: Date };

function view(r: LeadRow, userId: string): ShopLeadView {
  return { id: String(r._id), name: r.name, kind: r.kind, phone: r.phone, address: r.address, lat: r.lat, lng: r.lng, mine: String(r.addedBy) === userId, createdAt: new Date(r.createdAt).toISOString() };
}

/** Xaritaning ko'rinib turgan qismidagi bazaga qo'shilgan do'konlar (eng yangilari, ko'pi bilan 500 ta). */
export async function listShopLeads(user: SessionUser, box: z.infer<typeof bboxSchema>): Promise<ShopLeadView[]> {
  await connectDb();
  const rows = await ShopLead.find(
    { demo: user.demo ? true : { $ne: true }, lat: { $gte: box.s, $lte: box.n }, lng: { $gte: box.w, $lte: box.e } },
    { name: 1, kind: 1, phone: 1, address: 1, lat: 1, lng: 1, addedBy: 1, createdAt: 1 },
  )
    .sort({ createdAt: -1 })
    .limit(500)
    .lean<LeadRow[]>();
  return rows.map((r) => view(r, user.id));
}

/** Shu joyda (≈30 m ichida) shu nomli do'kon bormi — bir do'kon ikki marta qo'shilmasin. */
async function duplicate(input: ShopLeadInput, demo: boolean, exceptId?: string): Promise<boolean> {
  const near = await ShopLead.find(
    { demo: demo ? true : { $ne: true }, lat: { $gte: input.lat - 0.0003, $lte: input.lat + 0.0003 }, lng: { $gte: input.lng - 0.0004, $lte: input.lng + 0.0004 } },
    { name: 1 },
  ).lean();
  const key = (s: string) => s.toLocaleLowerCase("uz").replace(/[^\p{L}\p{N}]/gu, "");
  return near.some((r) => String(r._id) !== exceptId && key(r.name) === key(input.name));
}

export async function createShopLead(user: SessionUser, input: ShopLeadInput): Promise<ShopLeadView> {
  await connectDb();
  if (await duplicate(input, user.demo)) throw new AppError("SHOP_EXISTS");
  const doc = await ShopLead.create({ ...input, addedBy: user.id, demo: user.demo });
  return view(doc.toObject() as LeadRow, user.id);
}

/** Tahrirlash va o'chirish — faqat qo'shgan kompaniya yoki administrator. */
async function editable(user: SessionUser, id: string) {
  if (!isValidObjectId(id)) throw new AppError("NOT_FOUND");
  const doc = await ShopLead.findById(id);
  if (!doc || doc.demo !== user.demo) throw new AppError("NOT_FOUND");
  if (!user.isAdmin && String(doc.addedBy) !== user.id) throw new AppError("FORBIDDEN");
  return doc;
}

export async function updateShopLead(user: SessionUser, id: string, input: ShopLeadInput): Promise<ShopLeadView> {
  await connectDb();
  const doc = await editable(user, id);
  if (await duplicate(input, user.demo, id)) throw new AppError("SHOP_EXISTS");
  doc.set(input);
  await doc.save();
  return view(doc.toObject() as LeadRow, user.id);
}

export async function deleteShopLead(user: SessionUser, id: string): Promise<void> {
  await connectDb();
  const doc = await editable(user, id);
  await doc.deleteOne();
}
