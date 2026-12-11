import mongoose, { Schema, type Model, type Types } from "mongoose";
import { SHOP_KINDS, type ShopKind } from "@/lib/shopLeads";

/**
 * Platforma bazasidagi do'kon: kompaniya o'zi borgan yoki bilgan, lekin hali Savdochi'da ro'yxatdan o'tmagan do'konni
 * xaritaga qo'shadi. Baza barcha kompaniyalar uchun umumiy (sinov hisoblari — alohida); tahrirlash va o'chirish —
 * qo'shgan kompaniya yoki administrator.
 */
export interface ShopLeadDoc {
  _id: Types.ObjectId;
  name: string;
  kind: ShopKind;
  phone: string;
  address: string;
  lat: number;
  lng: number;
  addedBy: Types.ObjectId;
  demo: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const schema = new Schema<ShopLeadDoc>(
  {
    name: { type: String, required: true, trim: true, maxlength: 80 },
    kind: { type: String, enum: SHOP_KINDS, default: "general" },
    phone: { type: String, default: "" },
    address: { type: String, default: "", trim: true, maxlength: 160 },
    lat: { type: Number, required: true },
    lng: { type: Number, required: true },
    addedBy: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    demo: { type: Boolean, default: false },
  },
  { timestamps: true },
);
// Xaritaning ko'rinib turgan qismi bo'yicha qidiruv.
schema.index({ demo: 1, lat: 1, lng: 1 });

export const ShopLead: Model<ShopLeadDoc> = (mongoose.models.ShopLead as Model<ShopLeadDoc>) ?? mongoose.model<ShopLeadDoc>("ShopLead", schema);
