import type { Metadata } from "next";
import { Suspense } from "react";
import { getDictionary, getLocale } from "@/i18n/server";
import { after } from "next/server";
import { smsEnabled } from "@/server/sms";
import { botUsername, ensureWebhook } from "@/server/telegram";
import { RegisterForm } from "./RegisterForm";

export async function generateMetadata(): Promise<Metadata> {
  const t = getDictionary(await getLocale());
  return { title: t.auth.registerTitle };
}

/** Telefon egasi tasdiqlanadi: Telegram bot (bepul) va/yoki SMS kod — qaysi biri sozlangan bo'lsa. */
export default async function RegisterPage() {
  const telegram = Boolean(await botUsername());
  // Bot "/start reg_…" xabarlarini olishi uchun webhook o'rnatilgan bo'lsin (javobni kutdirmaydi).
  if (telegram) after(() => ensureWebhook());
  return (
    <Suspense>
      <RegisterForm sms={smsEnabled()} telegram={telegram} />
    </Suspense>
  );
}
