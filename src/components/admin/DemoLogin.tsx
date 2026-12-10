"use client";

import { Building2, LogIn, Store } from "lucide-react";
import { useState } from "react";
import { Avatar } from "@/components/ui/Avatar";
import { Button } from "@/components/ui/Button";
import { fmt, useI18n } from "@/i18n/client";
import { api } from "@/lib/apiClient";

export type DemoAccount = { key: "buyer" | "seller" | "seller2"; name: string; role: "buyer" | "seller"; products: number; orders: number };

/**
 * "Sinov hisoblari": demo do'kon va demo kompaniyalar — har biriga bir bosishda kirish (parolsiz, faqat administrator).
 * compact — admin bosh panelidagi qisqa ko'rinish (izohsiz).
 */
export function DemoLogin({ accounts, compact = false }: { accounts: DemoAccount[]; compact?: boolean }) {
  const { t } = useI18n();
  const a = t.adminPanel;
  const [busy, setBusy] = useState<DemoAccount["key"] | null>(null);
  const [error, setError] = useState(false);

  async function enter(key: DemoAccount["key"]) {
    setBusy(key);
    setError(false);
    const res = await api("/api/v1/admin/demo-login", { method: "POST", body: { role: key } });
    if (!res.ok) {
      setBusy(null);
      setError(true);
      return;
    }
    // To'liq qayta yuklash: menyu, belgilar va kesh yangi (demo) hisob bilan boshidan chiziladi.
    window.location.assign("/");
  }

  return (
    <div className="flex flex-col gap-3">
      {!compact && <p className="text-muted">{a.demoText}</p>}
      <ul className={compact ? "grid gap-2 md:grid-cols-3" : "flex flex-col gap-2"}>
        {accounts.map((acc) => {
          const Icon = acc.role === "buyer" ? Store : Building2;
          return (
            <li key={acc.key} className="flex items-center gap-3 rounded-xl border border-line bg-surface/70 p-3">
              <Avatar name={acc.name} size="sm" className="size-10 shrink-0" />
              <span className="min-w-0 flex-1">
                <span className="block truncate font-semibold">{acc.name}</span>
                <span className="flex items-center gap-1 text-[12px] text-muted">
                  <Icon size={12} aria-hidden />
                  {acc.role === "buyer" ? a.demoShop : a.demoCompany}
                  {!compact && ` · ${fmt(acc.role === "buyer" ? a.demoStatsShop : a.demoStatsCompany, { products: acc.products, orders: acc.orders })}`}
                </span>
              </span>
              <Button variant="secondary" loading={busy === acc.key} disabled={busy !== null} onClick={() => enter(acc.key)} className="h-9 shrink-0 px-3">
                <LogIn size={15} aria-hidden />
                {a.demoEnter}
              </Button>
            </li>
          );
        })}
      </ul>
      <p className="text-[13px] text-muted">{a.demoHint}</p>
      {error && (
        <p role="alert" className="text-[13px] text-danger">
          {t.errors.SERVER_ERROR}
        </p>
      )}
    </div>
  );
}
