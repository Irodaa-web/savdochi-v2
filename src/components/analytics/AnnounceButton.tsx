"use client";

import { Megaphone } from "lucide-react";
import { useState } from "react";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import { fmt, useI18n } from "@/i18n/client";
import { api } from "@/lib/apiClient";

const fieldClass = "w-full rounded-lg border border-line bg-surface px-3 text-[14px] outline-none focus:border-accent focus:ring-4 focus:ring-accent/15";

/** Kompaniya: bitta xabarni barcha faol hamkor do'konlarga yuborish (chatda va bildirishnoma bo'lib boradi). */
export function AnnounceButton({ partners, products }: { partners: number; products: { id: string; name: string }[] }) {
  const { t } = useI18n();
  const s = t.shops;
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [productId, setProductId] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

  async function send(e: React.FormEvent) {
    e.preventDefault();
    if (text.trim().length < 3) {
      setError(s.announceShort);
      return;
    }
    setBusy(true);
    setError(null);
    const res = await api<{ sent: number }>("/api/v1/seller/announce", { body: { text, productId } });
    setBusy(false);
    if (res.ok) {
      setDone(fmt(s.announceSent, { n: res.data.sent }));
      setText("");
      setProductId("");
      return;
    }
    const errs = t.errors as Record<string, string>;
    setError(res.error === "TOO_MANY_ATTEMPTS" ? s.announceLimit : (errs[res.error] ?? errs.SERVER_ERROR!));
  }

  return (
    <>
      <button
        type="button"
        onClick={() => {
          setDone(null);
          setError(null);
          setOpen(true);
        }}
        className="inline-flex cursor-pointer items-center gap-1 text-[13px] font-semibold text-accent hover:underline"
      >
        <Megaphone size={14} aria-hidden />
        {s.announce}
      </button>
      <Modal open={open} onClose={() => setOpen(false)} title={s.announceTitle}>
        {done ? (
          <div className="flex flex-col gap-3">
            <Alert tone="success">{done}</Alert>
            <Button type="button" variant="secondary" onClick={() => setOpen(false)}>
              {t.common.close}
            </Button>
          </div>
        ) : partners === 0 ? (
          <p className="text-[14px] text-muted">{s.announceNone}</p>
        ) : (
          <form onSubmit={send} className="flex flex-col gap-3" noValidate>
            <p className="text-[13px] text-muted">{fmt(s.announceHint, { n: partners })}</p>
            <label className="flex flex-col gap-1 text-[13px] font-medium">
              {s.announceText}
              <textarea
                className={`${fieldClass} min-h-28 py-2`}
                value={text}
                maxLength={1000}
                placeholder={s.announcePlaceholder}
                onChange={(e) => {
                  setText(e.target.value);
                  setError(null);
                }}
              />
              <span className="self-end text-[11px] font-normal text-muted tabular-nums">{text.length}/1000</span>
            </label>
            {products.length > 0 && (
              <label className="flex flex-col gap-1 text-[13px] font-medium">
                {s.announceProduct}
                <select className={`${fieldClass} h-10`} value={productId} onChange={(e) => setProductId(e.target.value)}>
                  <option value="">{s.announceNoProduct}</option>
                  {products.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </label>
            )}
            {error && <Alert tone="danger">{error}</Alert>}
            <Button type="submit" loading={busy}>
              <Megaphone size={16} aria-hidden />
              {fmt(s.announceSend, { n: partners })}
            </Button>
          </form>
        )}
      </Modal>
    </>
  );
}
