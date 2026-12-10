"use client";

import { LogOut } from "lucide-react";
import { useState } from "react";
import { useI18n } from "@/i18n/client";
import { api } from "@/lib/apiClient";
import { forgetNativeDevice } from "@/lib/nativeApp";
import { AccountSwitcher } from "./AccountSwitcher";
import { LogoutButton } from "./LogoutButton";

/** Profil sahifasidagi "Hisoblar": boshqa hisoblarga o'tish, hisob qo'shish, chiqish va barcha hisoblardan chiqish. */
export function ProfileAccounts({ demo = false }: { demo?: boolean }) {
  const { t } = useI18n();
  const [count, setCount] = useState(0);
  const [busy, setBusy] = useState(false);

  async function logoutAll() {
    setBusy(true);
    await forgetNativeDevice();
    await api("/api/v1/auth/logout", { method: "POST", body: { all: true } });
    window.location.assign("/login");
  }

  return (
    <div className="flex flex-col gap-3">
      {!demo && <AccountSwitcher onCount={setCount} />}
      <div className="flex flex-wrap items-center gap-2">
        <LogoutButton />
        {count > 1 && (
          <button
            type="button"
            onClick={logoutAll}
            disabled={busy}
            className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-xl px-3 text-[13px] font-semibold text-muted transition-colors hover:bg-danger-soft hover:text-danger disabled:opacity-60"
          >
            <LogOut size={15} aria-hidden />
            {t.accounts.logoutAll}
          </button>
        )}
      </div>
    </div>
  );
}
