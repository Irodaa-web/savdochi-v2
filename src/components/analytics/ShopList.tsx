"use client";

import clsx from "clsx";
import { BadgeCheck, Search } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { Avatar } from "@/components/ui/Avatar";
import { fmt, useI18n } from "@/i18n/client";
import { formatAmount } from "@/lib/catalog";
import type { ShopRow, ShopStatus } from "@/server/sellerShops";

type Tab = "all" | "active" | "requests" | "debtors";

/** Analitika: kompaniyaning barcha do'konlari — bo'limlar, qidiruv; bosilsa o'ng panelda do'kon ma'lumotlari ochiladi. */
/** period — tanlangan davr (havolada saqlanadi, 30 — standart). */
export function ShopList({ rows, period, selected }: { rows: ShopRow[]; period: number; selected: string | null }) {
  const { t } = useI18n();
  const s = t.shops;
  const [tab, setTab] = useState<Tab>(rows.some((r) => r.status === "incoming") ? "requests" : "all");
  const [q, setQ] = useState("");
  const counts = {
    all: rows.length,
    active: rows.filter((r) => r.status === "active").length,
    requests: rows.filter((r) => r.status === "incoming").length,
    debtors: rows.filter((r) => r.debt > 0).length,
  };
  const shown = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return rows.filter(
      (r) =>
        (tab === "all" || (tab === "active" && r.status === "active") || (tab === "requests" && r.status === "incoming") || (tab === "debtors" && r.debt > 0)) &&
        (!needle || r.name.toLowerCase().includes(needle)),
    );
  }, [rows, tab, q]);
  const statusText: Record<ShopStatus, string> = { active: s.statusActive, incoming: s.statusIncoming, outgoing: s.statusOutgoing, rejected: s.statusRejected, none: s.statusNone };

  return (
    <div className="flex flex-col gap-3">
      <div role="tablist" aria-label={s.title} className="flex flex-wrap gap-1 rounded-xl bg-surface-2/60 p-1">
        {(["all", "active", "requests", "debtors"] as const).map((k) => (
          <button
            key={k}
            type="button"
            role="tab"
            aria-selected={tab === k}
            onClick={() => setTab(k)}
            className={clsx("inline-flex h-8 flex-1 cursor-pointer items-center justify-center gap-1 rounded-lg px-2 text-[12.5px] font-semibold whitespace-nowrap transition-colors", tab === k ? "bg-surface text-text shadow-sm" : "text-muted hover:text-text")}
          >
            {s.tabs[k]}
            <span className={clsx("tabular-nums", k === "requests" && counts.requests > 0 ? "text-accent" : "text-muted")}>{counts[k]}</span>
          </button>
        ))}
      </div>
      <label className="flex h-9 items-center gap-2 rounded-xl border border-line bg-surface px-3 focus-within:border-accent">
        <Search size={15} className="text-muted" aria-hidden />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={s.search} aria-label={s.search} className="focus-none min-w-0 flex-1 bg-transparent text-[14px] outline-none" />
      </label>
      {shown.length === 0 ? (
        <p className="py-6 text-center text-[13px] text-muted">{rows.length === 0 ? s.empty : s.nothing}</p>
      ) : (
        <ul className="-mx-2 flex max-h-[640px] flex-col overflow-y-auto">
          {shown.map((r) => (
            <li key={r.id}>
              <Link
                href={`/analytics?${period === 30 ? "" : `period=${period}&`}shop=${r.id}`}
                scroll={false}
                aria-current={selected === r.id ? "true" : undefined}
                className={clsx("flex items-center gap-3 rounded-xl px-2 py-2.5 transition-colors hover:bg-accent-soft/60", selected === r.id && "bg-accent-soft")}
              >
                <Avatar name={r.name} src={r.logo} size="sm" className="size-9" />
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-1 text-[14px] font-semibold">
                    <span className="truncate">{r.name}</span>
                    {r.verified && <BadgeCheck size={14} className="shrink-0 text-accent" aria-label={t.catalog.verified} />}
                  </span>
                  <span className={clsx("block truncate text-[12px]", r.status === "incoming" ? "font-semibold text-accent" : "text-muted")}>
                    {statusText[r.status]} · {t.regions[r.region]}
                  </span>
                </span>
                <span className="shrink-0 text-right">
                  <span className="block text-[13px] font-semibold tabular-nums">{formatAmount(r.periodValue)}</span>
                  {r.debt > 0 ? (
                    <span className={clsx("block text-[11.5px] tabular-nums", r.overdue > 0 ? "font-semibold text-danger" : "text-muted")}>{fmt(s.debtShort, { sum: formatAmount(r.debt) })}</span>
                  ) : (
                    <span className="block text-[11.5px] text-muted tabular-nums">{fmt(s.ordersShort, { n: r.periodOrders })}</span>
                  )}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
