"use client";

import { ShoppingCart } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Avatar } from "@/components/ui/Avatar";
import { Modal } from "@/components/ui/Modal";
import { fmt, useI18n } from "@/i18n/client";
import { formatDateTime } from "@/i18n/format";
import { api } from "@/lib/apiClient";
import type { CartShop } from "@/server/products";

/**
 * "N ta do'kon savatida" — bosilsa, shu mahsulot (yoki productId berilmasa — istalgan mahsulotingiz)
 * savatida turgan do'konlar ro'yxati ochiladi: do'kon panelida (Analitika) yozish yoki taklif qilish uchun.
 */
export function CartShops({ productId, label, className }: { productId?: string; label: string; className?: string }) {
  const { t, locale } = useI18n();
  const [open, setOpen] = useState(false);
  const [shops, setShops] = useState<CartShop[] | null>(null);
  const units = t.units as Record<string, string>;

  async function show() {
    setOpen(true);
    if (shops) return;
    const res = await api<CartShop[]>(`/api/v1/seller/carts${productId ? `?product=${productId}` : ""}`);
    setShops(res.ok ? res.data : []);
  }

  return (
    <>
      <button type="button" onClick={show} className={className ?? "inline-flex cursor-pointer items-center gap-1 font-semibold text-accent hover:underline"}>
        <ShoppingCart size={14} aria-hidden />
        {label}
      </button>
      <Modal open={open} onClose={() => setOpen(false)} title={t.products.cartShopsTitle}>
        <p className="-mt-1 mb-3 text-[13px] text-muted">{t.products.cartsHint}</p>
        {shops === null ? (
          <p className="py-6 text-center text-muted">{t.common.loading}</p>
        ) : shops.length === 0 ? (
          <p className="py-6 text-center text-muted">{t.products.cartShopsEmpty}</p>
        ) : (
          <ul className="-mx-2 flex max-h-[60vh] flex-col overflow-y-auto">
            {shops.map((s) => (
              <li key={s.id}>
                <Link href={`/analytics?shop=${s.id}`} className="flex items-start gap-3 rounded-xl px-2 py-2.5 hover:bg-accent-soft/60">
                  <Avatar name={s.name} src={s.logo} size="sm" className="size-9" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold">{s.name}</span>
                    <span className="block text-[12px] text-muted">
                      {t.regions[s.region]} · {fmt(t.products.cartUpdated, { date: formatDateTime(s.updatedAt, locale, false) })}
                    </span>
                    <span className="mt-0.5 block text-[13px]">{s.items.map((i) => `${i.name} — ${i.quantity} ${units[i.unit] ?? i.unit}`).join(", ")}</span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Modal>
    </>
  );
}
