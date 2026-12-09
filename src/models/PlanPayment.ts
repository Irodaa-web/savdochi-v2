import mongoose, { Schema, type Model, type Types } from "mongoose";
import { ONLINE_PROVIDERS, type OnlineProvider } from "./OnlinePayment";

/**
 * Tarif uchun onlayn to'lov (hisob): kompaniya Tarif sahifasida "Payme/Click orqali to'lash"ni bosganda yaratiladi.
 * Pul platformaning o'z Payme/Click hisobiga tushadi. created → pending → paid | cancelled.
 * To'langach tarif darhol yoqiladi va To'lovlar jurnaliga (PlanOrder, source "online") yoziladi.
 */
export interface PlanPaymentDoc {
  _id: Types.ObjectId;
  provider: OnlineProvider;
  company: Types.ObjectId;
  plan: "standard" | "premium";
  months: number;
  /** So'm (butun son). Payme'ga tiyin = amount × 100. */
  amount: number;
  state: "created" | "pending" | "paid" | "cancelled";
  providerId: string | null;
  providerTime: number | null;
  prepareId: number | null;
  cancelledAfterPaid: boolean;
  reason: number | null;
  pendingAt: Date | null;
  paidAt: Date | null;
  cancelledAt: Date | null;
  /** To'langach yaratilgan To'lovlar jurnali yozuvi. */
  planOrder: Types.ObjectId | null;
  createdAt: Date;
}

const schema = new Schema<PlanPaymentDoc>(
  {
    provider: { type: String, enum: ONLINE_PROVIDERS, required: true },
    company: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    plan: { type: String, enum: ["standard", "premium"], required: true },
    months: { type: Number, required: true, min: 1, max: 24 },
    amount: { type: Number, required: true, min: 1 },
    state: { type: String, enum: ["created", "pending", "paid", "cancelled"], default: "created" },
    providerId: { type: String, default: null },
    providerTime: { type: Number, default: null },
    prepareId: { type: Number, default: null },
    cancelledAfterPaid: { type: Boolean, default: false },
    reason: { type: Number, default: null },
    pendingAt: { type: Date, default: null },
    paidAt: { type: Date, default: null },
    cancelledAt: { type: Date, default: null },
    planOrder: { type: Schema.Types.ObjectId, ref: "PlanOrder", default: null },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);
schema.index({ provider: 1, providerId: 1 }, { unique: true, partialFilterExpression: { providerId: { $type: "string" } } });
schema.index({ provider: 1, providerTime: 1 });

export const PlanPayment: Model<PlanPaymentDoc> = (mongoose.models.PlanPayment as Model<PlanPaymentDoc>) ?? mongoose.model<PlanPaymentDoc>("PlanPayment", schema);
