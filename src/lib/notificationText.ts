import type { Dictionary } from "@/i18n/dictionaries/uz";
import { fmt } from "@/i18n/format";

/** Profil maydonlari kodlari (profileIncomplete bildirishnomasidagi "missing" parametri). */
export const PROFILE_FIELDS = ["address", "about", "delivery", "requisites"] as const;
export type ProfileField = (typeof PROFILE_FIELDS)[number];

/**
 * Bildirishnoma matni foydalanuvchi tilida: holat, tarif va profil maydonlari kodlari so'z bilan.
 * Saytdagi menyu, Telegram va push bir xil matnni ko'rsatadi.
 */
export function notificationText(t: Dictionary, type: string, params: Record<string, string | number>): string {
  const s = String(params.status ?? "");
  const plan = String(params.plan ?? "");
  const field: Record<ProfileField, string> = { address: t.profile.itemAddress, about: t.profile.itemAbout, delivery: t.profile.itemDelivery, requisites: t.profile.itemRequisites };
  const missing = String(params.missing ?? "")
    .split(",")
    .filter((k): k is ProfileField => k in field)
    .map((k) => field[k].charAt(0).toLowerCase() + field[k].slice(1))
    .join(", ");
  const values = {
    ...params,
    status: (t.orderStatus as Record<string, string>)[s] ?? (t.paymentStatus as Record<string, string>)[s] ?? s,
    plan: (t.plans.names as Record<string, string>)[plan] ?? plan,
    missing,
  };
  return fmt((t.notifications.types as Record<string, string>)[type] ?? type, values);
}
