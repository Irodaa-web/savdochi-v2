import { ok } from "@/lib/api";
import { nativePushEnabled } from "@/server/nativePush";

export const dynamic = "force-dynamic";

/**
 * Mobil ilova sozlamalari (ochiq): eng past ruxsat etilgan versiya — undan eski ilova "Yangilang" deb so'raydi.
 * Vercel: APP_MIN_VERSION, APP_LATEST_VERSION, ANDROID_STORE_URL, IOS_STORE_URL.
 */
export async function GET() {
  return ok({
    minVersion: process.env.APP_MIN_VERSION?.trim() || "1.0.0",
    latestVersion: process.env.APP_LATEST_VERSION?.trim() || process.env.APP_MIN_VERSION?.trim() || "1.0.0",
    stores: { android: process.env.ANDROID_STORE_URL?.trim() || null, ios: process.env.IOS_STORE_URL?.trim() || null },
    push: nativePushEnabled(),
  });
}
