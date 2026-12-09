"use client";

import { Download } from "lucide-react";
import { useEffect, useState } from "react";
import { useI18n } from "@/i18n/client";
import { api } from "@/lib/apiClient";
import { appPlugin, isNativeApp, nativePlatform, pushPlugin, rememberDeviceToken, versionLess } from "@/lib/nativeApp";

type AppConfig = { minVersion: string; stores: { android: string | null; ios: string | null }; push: { android: boolean; ios: boolean } };

/**
 * Mobil ilova ichida (kirgan foydalanuvchi uchun): telefon bildirishnomalari, Android "orqaga" tugmasi
 * va eski versiyada "Ilovani yangilang". Oddiy brauzerda hech narsa qilmaydi.
 */
export function NativeBridge() {
  const { t } = useI18n();
  const [update, setUpdate] = useState<string | null>(null);

  useEffect(() => {
    if (!isNativeApp()) return;
    const platform = nativePlatform();
    const listeners: Promise<{ remove: () => Promise<void> }>[] = [];
    const app = appPlugin();
    const push = pushPlugin();

    // Android "orqaga": sahifa tarixida orqaga, tarix bo'lmasa — ilovadan chiqish.
    if (app) listeners.push(app.addListener("backButton", ((e: { canGoBack: boolean }) => (e.canGoBack ? history.back() : void app.exitApp())) as (d: never) => void));

    void (async () => {
      const res = await api<AppConfig>("/api/v1/app/config");
      if (!res.ok) return;
      const info = await app?.getInfo().catch(() => null);
      if (info && versionLess(info.version, res.data.minVersion)) {
        setUpdate((platform && res.data.stores[platform]) || "");
        return;
      }
      if (!push || !platform || !res.data.push[platform]) return;
      listeners.push(
        push.addListener("registration", ((r: { value: string }) => {
          rememberDeviceToken(r.value);
          void api("/api/v1/push/device", { body: { token: r.value, platform } });
        }) as (d: never) => void),
      );
      // Bildirishnoma bosilsa — tegishli sahifa ochiladi (faqat o'z saytimiz ichidagi yo'l).
      listeners.push(
        push.addListener("pushNotificationActionPerformed", ((a: { notification?: { data?: { link?: string } } }) => {
          const link = a.notification?.data?.link;
          if (link && link.startsWith("/") && !link.startsWith("//")) window.location.assign(link);
        }) as (d: never) => void),
      );
      let perm = (await push.checkPermissions()).receive;
      if (perm === "prompt" || perm === "prompt-with-rationale") perm = (await push.requestPermissions()).receive as typeof perm;
      if (perm === "granted") await push.register();
    })().catch(() => undefined);

    return () => {
      for (const l of listeners) void l.then((x) => x.remove()).catch(() => undefined);
    };
  }, []);

  if (update === null) return null;
  return (
    <div role="alertdialog" aria-modal="true" className="fixed inset-0 z-[100] flex items-center justify-center bg-[rgb(7_13_26/0.6)] p-6 backdrop-blur-sm">
      <div className="glass-strong flex w-full max-w-sm flex-col items-center gap-3 rounded-2xl p-6 text-center">
        <span className="flex size-12 items-center justify-center rounded-2xl bg-accent-soft text-accent">
          <Download size={22} aria-hidden />
        </span>
        <h2 className="text-[18px] font-bold">{t.app.updateTitle}</h2>
        <p className="text-[14px] text-muted">{t.app.updateText}</p>
        {update && (
          <a href={update} className="btn-primary mt-1 inline-flex h-11 w-full items-center justify-center rounded-xl font-semibold">
            {t.app.updateButton}
          </a>
        )}
      </div>
    </div>
  );
}
