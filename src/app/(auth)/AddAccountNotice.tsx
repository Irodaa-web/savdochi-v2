"use client";

import { UserPlus } from "lucide-react";
import Link from "next/link";
import { useI18n } from "@/i18n/client";

/** Kirgan foydalanuvchi yana bir hisob qo'shayotganda (?add=1): izoh va orqaga qaytish. */
export function AddAccountNotice() {
  const { t } = useI18n();
  const a = t.accounts;
  return (
    <div className="flex items-start gap-3 rounded-xl border border-accent/25 bg-accent-soft/70 px-4 py-3">
      <UserPlus size={18} className="mt-0.5 shrink-0 text-accent" aria-hidden />
      <div className="min-w-0 flex-1">
        <p className="font-semibold">{a.addTitle}</p>
        <p className="text-[13px] text-muted">{a.addNote}</p>
      </div>
      <Link href="/" className="shrink-0 text-[13px] font-semibold text-accent hover:underline">
        {a.cancel}
      </Link>
    </div>
  );
}
