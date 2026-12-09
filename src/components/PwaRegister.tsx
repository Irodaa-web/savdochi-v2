"use client";

import { useEffect } from "react";
import { isNativeApp } from "@/lib/nativeApp";

/** Xizmat ishchisini ro'yxatdan o'tkazadi (faqat production'da; mobil ilova ichida — kerak emas, push ilovaning o'zida). */
export function PwaRegister() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator) || isNativeApp()) return;
    navigator.serviceWorker.register("/sw.js").catch(() => {});
  }, []);
  return null;
}
