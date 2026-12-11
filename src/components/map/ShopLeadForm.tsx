"use client";

import { Crosshair, LocateFixed, MapPin } from "lucide-react";
import { useState } from "react";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { useI18n } from "@/i18n/client";
import { api } from "@/lib/apiClient";
import { SHOP_KINDS, type ShopKind } from "@/lib/shopLeads";
import type { ShopLeadView } from "@/lib/shopLeads";
import type { LatLng } from "./engine";

export type LeadDraft = { id?: string; name: string; kind: ShopKind; phone: string; address: string; point: LatLng | null };

const inputClass = "h-10 w-full rounded-lg border border-line bg-surface px-3 text-[14px] outline-none focus:border-accent focus:ring-4 focus:ring-accent/15";

/**
 * Do'konni bazaga qo'shish yoki tahrirlash formasi. Joy xaritada bosib yoki "Joylashuvim" bilan tanlanadi.
 * picking — joy tanlash rejimi yoqilganmi (xarita bosilishini kutyapti).
 */
export function ShopLeadForm({
  draft,
  picking,
  onChange,
  onPick,
  onLocate,
  onSaved,
  onCancel,
}: {
  draft: LeadDraft;
  picking: boolean;
  onChange: (d: LeadDraft) => void;
  onPick: () => void;
  onLocate: () => void;
  onSaved: (lead: ShopLeadView, created: boolean) => void;
  onCancel: () => void;
}) {
  const { t } = useI18n();
  const m = t.map;
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [failure, setFailure] = useState<string | null>(null);
  const kinds = m.kinds as Record<string, string>;
  const set = (patch: Partial<LeadDraft>) => onChange({ ...draft, ...patch });

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setFailure(null);
    const local: Record<string, string> = {};
    if (draft.name.trim().length < 2) local.name = m.errName;
    if (!draft.point) local.location = m.addPick;
    setErrors(local);
    if (Object.keys(local).length) return;
    setBusy(true);
    const body = { name: draft.name, kind: draft.kind, phone: draft.phone, address: draft.address, lat: draft.point!.lat, lng: draft.point!.lng };
    const res = draft.id ? await api<ShopLeadView>(`/api/v1/map/shops/${draft.id}`, { method: "PATCH", body }) : await api<ShopLeadView>("/api/v1/map/shops", { body });
    setBusy(false);
    if (res.ok) {
      onSaved(res.data, !draft.id);
      return;
    }
    const fieldText: Record<string, string> = { name: m.errName, phone: m.errPhone, location: m.errLocation, lat: m.errLocation, lng: m.errLocation };
    if (res.fields && Object.keys(res.fields).length) {
      setErrors(Object.fromEntries(Object.keys(res.fields).map((k) => [k === "lat" || k === "lng" ? "location" : k, fieldText[k] ?? m.errLocation])));
      return;
    }
    const errs = t.errors as Record<string, string>;
    setFailure(errs[res.error] ?? errs.SERVER_ERROR!);
  }

  return (
    <form onSubmit={save} className="flex flex-col gap-3" noValidate>
      <p className="font-semibold">{draft.id ? m.editTitle : m.addTitle}</p>

      <div className="flex flex-col gap-1.5">
        {draft.point ? (
          <p className="flex items-center gap-1.5 text-[13px] text-muted">
            <MapPin size={14} className="shrink-0 text-accent" aria-hidden />
            {draft.point.lat.toFixed(5)}, {draft.point.lng.toFixed(5)}
          </p>
        ) : (
          <p className="flex items-center gap-1.5 rounded-lg bg-accent-soft px-3 py-2 text-[13px] font-medium text-accent">
            <Crosshair size={14} className="shrink-0" aria-hidden />
            {m.addPick}
          </p>
        )}
        <div className="flex flex-wrap gap-2">
          {draft.point && !picking && (
            <button type="button" onClick={onPick} className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border border-line px-2.5 text-[13px] font-semibold hover:border-accent/40 hover:text-accent">
              <Crosshair size={14} aria-hidden />
              {m.pickAgain}
            </button>
          )}
          <button type="button" onClick={onLocate} className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border border-line px-2.5 text-[13px] font-semibold hover:border-accent/40 hover:text-accent">
            <LocateFixed size={14} aria-hidden />
            {m.addMyLocation}
          </button>
        </div>
        {errors.location && <p className="text-[12px] text-danger">{errors.location}</p>}
      </div>

      <label className="flex flex-col gap-1 text-[13px] font-medium">
        {m.fieldName}
        <input className={inputClass} value={draft.name} maxLength={80} onChange={(e) => set({ name: e.target.value })} aria-invalid={Boolean(errors.name)} autoComplete="off" />
        {errors.name && <span className="text-[12px] font-normal text-danger">{errors.name}</span>}
      </label>
      <label className="flex flex-col gap-1 text-[13px] font-medium">
        {m.fieldKind}
        <select className={inputClass} value={draft.kind} onChange={(e) => set({ kind: e.target.value as ShopKind })}>
          {SHOP_KINDS.map((k) => (
            <option key={k} value={k}>
              {kinds[k] ?? k}
            </option>
          ))}
        </select>
      </label>
      <label className="flex flex-col gap-1 text-[13px] font-medium">
        {m.fieldPhone}
        <input className={inputClass} value={draft.phone} inputMode="tel" maxLength={30} placeholder="+998 90 123 45 67" onChange={(e) => set({ phone: e.target.value })} aria-invalid={Boolean(errors.phone)} />
        {errors.phone && <span className="text-[12px] font-normal text-danger">{errors.phone}</span>}
      </label>
      <label className="flex flex-col gap-1 text-[13px] font-medium">
        {m.fieldAddress}
        <input className={inputClass} value={draft.address} maxLength={160} onChange={(e) => set({ address: e.target.value })} />
      </label>

      <p className="text-[12px] text-muted">{m.addHint}</p>
      {failure && <Alert tone="danger">{failure}</Alert>}
      <div className="flex gap-2">
        <Button type="submit" loading={busy} className="flex-1">
          {m.save}
        </Button>
        <Button type="button" variant="secondary" onClick={onCancel} disabled={busy}>
          {t.common.cancel}
        </Button>
      </div>
    </form>
  );
}
