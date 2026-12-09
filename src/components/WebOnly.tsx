"use client";

import { useEffect, useState } from "react";
import { isNativeApp } from "@/lib/nativeApp";

/** Faqat brauzerda ko'rsatiladi (mobil ilova ichida — yashirin), masalan "Telefonga o'rnating" maslahati. */
export function WebOnly({ children }: { children: React.ReactNode }) {
  const [native, setNative] = useState(false);
  useEffect(() => setNative(isNativeApp()), []);
  return native ? null : <>{children}</>;
}
