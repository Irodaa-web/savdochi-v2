import mongoose, { Schema, type Model, type Types } from "mongoose";

export const DEVICE_PLATFORMS = ["android", "ios"] as const;
export type DevicePlatform = (typeof DEVICE_PLATFORMS)[number];

/**
 * Mobil ilova (Android/iPhone) qurilmasining push tokeni (Firebase Cloud Messaging).
 * Bitta qurilma — bitta token; hisob almashtirilsa token yangi hisobga o'tadi.
 */
export interface DeviceTokenDoc {
  _id: Types.ObjectId;
  user: Types.ObjectId;
  token: string;
  platform: DevicePlatform;
  createdAt: Date;
  updatedAt: Date;
}

const schema = new Schema<DeviceTokenDoc>(
  {
    user: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    token: { type: String, required: true, unique: true, maxlength: 4096 },
    platform: { type: String, enum: DEVICE_PLATFORMS, required: true },
  },
  { timestamps: true },
);

export const DeviceToken: Model<DeviceTokenDoc> = (mongoose.models.DeviceToken as Model<DeviceTokenDoc>) ?? mongoose.model<DeviceTokenDoc>("DeviceToken", schema);
