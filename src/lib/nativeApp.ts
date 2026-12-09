/**
 * Mobil ilova (Capacitor) ichida ishlash: sayt ilova ichida ochilganda Capacitor `window.Capacitor` ko'prigini qo'shadi.
 * Pluginlar (Push, App) shu ko'prik orqali chaqiriladi — saytga alohida kutubxona qo'shilmaydi.
 */
type Listener = { remove: () => Promise<void> };
type PushPlugin = {
  checkPermissions: () => Promise<{ receive: "granted" | "denied" | "prompt" | "prompt-with-rationale" }>;
  requestPermissions: () => Promise<{ receive: string }>;
  register: () => Promise<void>;
  addListener: (event: string, cb: (data: never) => void) => Promise<Listener>;
};
type AppPlugin = {
  getInfo: () => Promise<{ version: string; build: string }>;
  exitApp: () => Promise<void>;
  addListener: (event: string, cb: (data: never) => void) => Promise<Listener>;
};
type CapacitorBridge = {
  isNativePlatform?: () => boolean;
  getPlatform?: () => "android" | "ios" | "web";
  Plugins?: { PushNotifications?: PushPlugin; App?: AppPlugin };
};

const DEVICE_TOKEN_KEY = "sv_device_token";

function cap(): CapacitorBridge | null {
  if (typeof window === "undefined") return null;
  const c = (window as unknown as { Capacitor?: CapacitorBridge }).Capacitor;
  return c?.isNativePlatform?.() ? c : null;
}

export const isNativeApp = (): boolean => cap() !== null;
export const nativePlatform = (): "android" | "ios" | null => {
  const p = cap()?.getPlatform?.();
  return p === "android" || p === "ios" ? p : null;
};
export const pushPlugin = () => cap()?.Plugins?.PushNotifications ?? null;
export const appPlugin = () => cap()?.Plugins?.App ?? null;

export function rememberDeviceToken(token: string): void {
  try {
    localStorage.setItem(DEVICE_TOKEN_KEY, token);
  } catch {
    // saqlab bo'lmadi — keyingi ochilishda qayta olinadi
  }
}

/** Hisobdan chiqishdan oldin: shu telefon endi bu hisob xabarlarini olmasin. */
export async function forgetNativeDevice(): Promise<void> {
  if (!isNativeApp()) return;
  let token: string | null = null;
  try {
    token = localStorage.getItem(DEVICE_TOKEN_KEY);
  } catch {
    token = null;
  }
  if (!token) return;
  await fetch("/api/v1/push/device", { method: "DELETE", headers: { "content-type": "application/json" }, body: JSON.stringify({ token }) }).catch(() => undefined);
}

/** "1.2.10" > "1.2.9" — semantik versiyalarni solishtirish. */
export function versionLess(a: string, b: string): boolean {
  const pa = a.split(".").map((n) => Number.parseInt(n, 10) || 0);
  const pb = b.split(".").map((n) => Number.parseInt(n, 10) || 0);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    if ((pa[i] ?? 0) !== (pb[i] ?? 0)) return (pa[i] ?? 0) < (pb[i] ?? 0);
  }
  return false;
}
