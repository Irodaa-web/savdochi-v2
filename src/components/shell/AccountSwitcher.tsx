"use client";

import { Check, UserPlus, X } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Avatar } from "@/components/ui/Avatar";
import { fmt, useI18n } from "@/i18n/client";
import { api } from "@/lib/apiClient";
import type { AccountView } from "@/lib/auth/session";

type Accounts = { items: AccountView[]; max: number };

/** Hisob tagidagi izoh: rol (xodim — roli va kompaniya nomi). */
export function useAccountLabel() {
  const { t } = useI18n();
  return (a: Pick<AccountView, "role" | "isAdmin" | "staff" | "name">) => (a.staff ? `${t.staff.roles[a.staff.role]} · ${a.name}` : a.isAdmin ? t.admin.title : t.roles[a.role]);
}

/**
 * Profil menyusidagi "Hisoblar": shu brauzerda saqlangan boshqa hisoblar (bir bosishda o'tish),
 * ro'yxatdan olib tashlash va yangi hisob qo'shish.
 */
export function AccountSwitcher({ onCount }: { onCount?: (n: number) => void }) {
  const { t } = useI18n();
  const a = t.accounts;
  const label = useAccountLabel();
  const [data, setData] = useState<Accounts | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    void api<Accounts>("/api/v1/auth/accounts").then((res) => {
      if (res.ok) setData(res.data);
    });
  }, []);
  useEffect(() => {
    if (data) onCount?.(data.items.length);
  }, [data, onCount]);

  async function switchTo(key: string) {
    setBusy(key);
    setError(false);
    const res = await api("/api/v1/auth/accounts/switch", { method: "POST", body: { key } });
    if (res.ok) {
      // To'liq qayta yuklash: menyu, belgilar va sahifa yangi hisob bilan boshidan chiziladi.
      window.location.assign("/");
      return;
    }
    setBusy(null);
    setError(true);
    setData((d) => (d ? { ...d, items: d.items.filter((i) => i.key !== key) } : d));
  }

  async function remove(key: string) {
    const res = await api<{ items: AccountView[] }>(`/api/v1/auth/accounts?key=${key}`, { method: "DELETE" });
    if (res.ok) setData((d) => (d ? { ...d, items: res.data.items } : d));
  }

  const others = data?.items.filter((i) => !i.current) ?? [];
  const full = data ? data.items.length >= data.max : false;

  return (
    <div className="mb-1.5 border-b border-line pb-1.5">
      {others.map((acc) => (
        <div key={acc.key} className="group flex items-center rounded-xl transition-colors hover:bg-accent-soft/70">
          <button
            type="button"
            role="menuitem"
            onClick={() => switchTo(acc.key)}
            disabled={busy !== null}
            aria-label={fmt(a.switchTo, { name: acc.staff?.name ?? acc.name })}
            className="flex min-w-0 flex-1 cursor-pointer items-center gap-3 px-3 py-2 text-left disabled:opacity-60"
          >
            <Avatar name={acc.staff?.name ?? acc.name} src={acc.logo} size="sm" className="size-8 shrink-0" />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[14px] font-medium">{acc.staff?.name ?? acc.name}</span>
              <span className="block truncate text-[12px] text-muted">{label(acc)}</span>
            </span>
            {busy === acc.key && <span className="size-4 shrink-0 animate-spin rounded-full border-2 border-accent border-r-transparent" aria-hidden />}
          </button>
          <button
            type="button"
            onClick={() => remove(acc.key)}
            aria-label={fmt(a.remove, { name: acc.staff?.name ?? acc.name })}
            title={fmt(a.remove, { name: acc.staff?.name ?? acc.name })}
            className="mr-1 flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-lg text-muted opacity-60 transition hover:bg-danger-soft hover:text-danger hover:opacity-100 sm:opacity-0 sm:group-hover:opacity-100 sm:focus-visible:opacity-100"
          >
            <X size={14} aria-hidden />
          </button>
        </div>
      ))}
      {error && <p className="px-3 py-1 text-[12px] text-danger">{a.expired}</p>}
      {full ? (
        <p className="px-3 py-2 text-[12px] text-muted">{fmt(a.full, { n: data!.max })}</p>
      ) : (
        <Link role="menuitem" href="/login?add=1" className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-text transition-colors hover:bg-accent-soft/70 hover:text-accent">
          <span className="flex size-8 shrink-0 items-center justify-center rounded-full border border-dashed border-line text-muted">
            <UserPlus size={15} aria-hidden />
          </span>
          {a.add}
        </Link>
      )}
    </div>
  );
}

/** Joriy hisob belgisi (menyu sarlavhasida). */
export function CurrentMark() {
  const { t } = useI18n();
  return <Check size={16} className="shrink-0 text-accent" aria-label={t.accounts.current} />;
}
