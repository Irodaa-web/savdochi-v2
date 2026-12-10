"use client";

import clsx from "clsx";
import { CheckCircle2, Clock, Send, Store, Truck } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { PasswordField, SelectField, TextField } from "@/components/ui/Field";
import { fmt, useI18n } from "@/i18n/client";
import { api } from "@/lib/apiClient";
import { REGION_CODES } from "@/lib/regions";
import { formatPhone } from "@/lib/phone";
import { errorText, safeNext } from "../authHelpers";
import { AddAccountNotice } from "../AddAccountNotice";

type Role = "buyer" | "seller";

const RESEND_SECONDS = 60;

/**
 * Ro'yxatdan o'tish. Telefon egasi tasdiqlanadi (sozlanganiga qarab):
 * `telegram` — bot orqali (foydalanuvchi o'z kontaktini yuboradi), `sms` — SMS kod. Forma: ma'lumotlar → tasdiqlash.
 */
export function RegisterForm({ sms = false, telegram = false }: { sms?: boolean; telegram?: boolean }) {
  const { t } = useI18n();
  const router = useRouter();
  const params = useSearchParams();
  const next = safeNext(params.get("next"));
  // Kirgan foydalanuvchi yana bir hisob qo'shmoqda: joriy hisobi "saqlangan hisoblar"da qoladi.
  const adding = params.get("add") === "1";
  // Taklif havolasi (?ref=KOD) — kompaniyani taklif qilishgan: kompaniya roli tanlangan holda ochiladi.
  const ref = params.get("ref")?.trim().slice(0, 16) || undefined;
  const [role, setRole] = useState<Role>(ref ? "seller" : "buyer");
  const [form, setForm] = useState({ name: "", phone: "", region: "", password: "" });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fields, setFields] = useState<Record<string, string>>({});
  const [step, setStep] = useState<"form" | "verify" | "code">("form");
  // Telegram orqali tasdiqlash: maxfiy kalit, bot havolasi va holat (sahifa har 2,5 soniyada tekshiradi).
  const [tg, setTg] = useState<{ nonce: string; url: string; state: "pending" | "verified" | "expired" } | null>(null);
  const [code, setCode] = useState("");
  const [wait, setWait] = useState(0);
  useEffect(() => {
    if (wait <= 0) return;
    const timer = setTimeout(() => setWait((w) => w - 1), 1000);
    return () => clearTimeout(timer);
  }, [wait]);

  const set = (key: keyof typeof form) => (e: { target: { value: string } }) => setForm((f) => ({ ...f, [key]: e.target.value }));
  const fieldError = (key: string) => (fields[key] ? errorText(t, fields[key]) : undefined);

  async function requestCode() {
    setLoading(true);
    setError(null);
    setFields({});
    const res = await api("/api/v1/auth/code", { body: { phone: form.phone, purpose: "register" } });
    setLoading(false);
    if (res.ok) {
      setStep("code");
      setCode("");
      setWait(RESEND_SECONDS);
      return;
    }
    if (res.fields) setFields(res.fields);
    else setError(errorText(t, res.error));
  }

  async function startTelegram() {
    setLoading(true);
    setError(null);
    setFields({});
    const res = await api<{ nonce: string; url: string }>("/api/v1/auth/verify/telegram", { body: { phone: form.phone } });
    setLoading(false);
    if (res.ok) {
      setTg({ ...res.data, state: "pending" });
      setStep("verify");
      return;
    }
    if (res.fields) setFields(res.fields);
    else setError(errorText(t, res.error));
  }

  // Telegram'da tasdiqlanishini kutish; tasdiqlangach hisob avtomatik yaratiladi.
  useEffect(() => {
    if (step !== "verify" || !tg || tg.state !== "pending") return;
    const timer = setInterval(async () => {
      const res = await api<{ state: "pending" | "verified" | "expired" }>(`/api/v1/auth/verify/telegram?nonce=${tg.nonce}`);
      if (res.ok && res.data.state !== "pending") setTg((v) => (v ? { ...v, state: res.data.state } : v));
    }, 2500);
    return () => clearInterval(timer);
  }, [step, tg]);
  useEffect(() => {
    if (step === "verify" && tg?.state === "verified") void register({ verification: tg.nonce });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- faqat holat "verified" bo'lganda bir marta
  }, [tg?.state]);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (step === "form" && telegram) return startTelegram();
    if (step === "form" && sms) return requestCode();
    await register(step === "code" ? { code } : {});
  }

  async function register(proof: { code?: string; verification?: string }) {
    setLoading(true);
    setError(null);
    setFields({});
    const res = await api("/api/v1/auth/register", { body: { role, ...form, ...proof, ...(ref ? { ref } : {}) } });
    if (res.ok) {
      router.replace(next);
      router.refresh();
      return;
    }
    setLoading(false);
    if (res.fields) {
      setFields(res.fields);
      // Xato kodda emas, boshqa maydonda bo'lsa — birinchi bosqichga qaytamiz.
      if (Object.keys(res.fields).some((k) => k !== "code")) setStep("form");
      // Telegram kaliti yaroqsiz bo'lib qolgan — qaytadan tasdiqlash kerak.
      if (res.fields.code === "verificationRequired") {
        setTg(null);
        setStep("form");
        setError(errorText(t, "verificationRequired"));
      }
    } else setError(errorText(t, res.error));
  }

  // "… {terms} va {privacy} …" matnini havolalar atrofidagi uch bo'lakka ajratadi.
  const consent = t.landing.consent.split(/\{terms\}|\{privacy\}/);

  const roles: { value: Role; title: string; hint: string; Icon: typeof Store }[] = [
    { value: "buyer", title: t.auth.roleBuyer, hint: t.auth.roleBuyerHint, Icon: Store },
    { value: "seller", title: t.auth.roleSeller, hint: t.auth.roleSellerHint, Icon: Truck },
  ];

  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-5">
      <div>
        <h1 className="text-[26px] font-bold tracking-tight">{t.auth.registerTitle}</h1>
        <p className="mt-1.5 text-muted">{t.auth.registerSubtitle}</p>
      </div>
      {adding && <AddAccountNotice />}
      {ref && role === "seller" && <p className="rounded-xl bg-amber-50 px-3 py-2 text-[13px] text-amber-900 ring-1 ring-amber-300/60 ring-inset dark:bg-amber-400/10 dark:text-amber-200 dark:ring-amber-300/25">{t.referral.registerNote}</p>}

      {error && <Alert>{error}</Alert>}

      {step === "verify" && tg && (
        <div className="flex flex-col gap-4">
          <div>
            <h2 className="text-[18px] font-semibold">{t.auth.verifyTitle}</h2>
            <p className="mt-1 text-[14px] font-medium tabular-nums">{fmt(t.auth.verifyPhone, { phone: formatPhone(`+998${form.phone.replace(/\D/g, "").slice(-9)}`) })}</p>
            <p className="mt-2 text-[14px] text-muted">{t.auth.verifyTelegramLead}</p>
          </div>
          {tg.state === "expired" ? (
            <>
              <Alert>{t.auth.verifyExpired}</Alert>
              <Button type="button" size="lg" block loading={loading} onClick={startTelegram}>
                {t.auth.verifyRetry}
              </Button>
            </>
          ) : (
            <>
              <a
                href={tg.url}
                target="_blank"
                rel="noreferrer"
                aria-disabled={tg.state === "verified"}
                className="btn-primary sheen inline-flex h-12 items-center justify-center gap-2 rounded-xl text-[15px] font-semibold transition-all hover:brightness-110"
              >
                <Send size={18} aria-hidden />
                {t.auth.openTelegram}
              </a>
              <p role="status" className="flex items-start gap-2 rounded-xl bg-surface-2/60 px-3.5 py-3 text-[14px]">
                {tg.state === "verified" ? <CheckCircle2 size={18} className="mt-0.5 shrink-0 text-success" aria-hidden /> : <Clock size={18} className="mt-0.5 shrink-0 animate-pulse text-accent" aria-hidden />}
                <span>{tg.state === "verified" ? t.auth.verifiedTelegram : t.auth.waitingTelegram}</span>
              </p>
            </>
          )}
          <div className="flex flex-wrap justify-between gap-2 text-[14px]">
            {sms ? (
              <button type="button" className="cursor-pointer font-semibold text-accent hover:underline" disabled={loading} onClick={requestCode}>
                {t.auth.useSms}
              </button>
            ) : (
              <span />
            )}
            <button type="button" className="cursor-pointer text-muted hover:text-text" onClick={() => setStep("form")}>
              {t.auth.changePhone}
            </button>
          </div>
        </div>
      )}

      {step === "code" && (
        <>
          <Alert tone="info">{fmt(t.auth.codeSent, { phone: form.phone })}</Alert>
          <TextField
            label={t.auth.code}
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={6}
            placeholder="000000"
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
            error={fieldError("code")}
            required
            autoFocus
          />
          <Button type="submit" size="lg" block loading={loading} disabled={code.length !== 6}>
            {t.auth.registerButton}
          </Button>
          <div className="flex flex-wrap justify-between gap-2 text-[14px]">
            <button type="button" className="cursor-pointer font-semibold text-accent hover:underline disabled:cursor-default disabled:text-muted disabled:no-underline" disabled={wait > 0 || loading} onClick={requestCode}>
              {wait > 0 ? fmt(t.auth.resendIn, { n: wait }) : t.auth.resend}
            </button>
            <button type="button" className="cursor-pointer text-muted hover:text-text" onClick={() => setStep("form")}>
              {t.auth.changePhone}
            </button>
          </div>
        </>
      )}

      <div className={clsx("flex flex-col gap-5", step !== "form" && "hidden")}>
      <fieldset className="flex flex-col gap-1.5">
        <legend className="mb-1.5 text-[13px] font-medium">{t.auth.roleLabel}</legend>
        <div className="grid grid-cols-2 gap-3">
          {roles.map(({ value, title, hint, Icon }) => {
            const active = role === value;
            return (
              <label
                key={value}
                className={clsx(
                  "flex cursor-pointer flex-col gap-2 rounded-xl border p-3.5 transition-colors has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2",
                  active ? "border-accent bg-accent-soft" : "border-line bg-surface hover:border-muted/40",
                )}
              >
                <input type="radio" name="role" value={value} checked={active} onChange={() => setRole(value)} className="sr-only" />
                <span className={clsx("flex size-9 items-center justify-center rounded-lg", active ? "bg-accent text-accent-fg" : "bg-surface-2 text-muted")}>
                  <Icon size={18} aria-hidden />
                </span>
                <span className="font-semibold">{title}</span>
                <span className="text-[13px] leading-snug text-muted">{hint}</span>
              </label>
            );
          })}
        </div>
      </fieldset>

      <TextField
        label={t.auth.name}
        placeholder={t.auth.namePlaceholder}
        autoComplete="organization"
        value={form.name}
        onChange={set("name")}
        error={fieldError("name")}
        required
      />
      <TextField
        label={t.auth.phone}
        prefix="+998"
        type="tel"
        inputMode="tel"
        autoComplete="tel-national"
        placeholder="90 123 45 67"
        value={form.phone}
        onChange={set("phone")}
        error={fieldError("phone")}
        required
      />
      <SelectField
        label={t.auth.region}
        value={form.region}
        onChange={set("region")}
        placeholder={t.auth.region}
        options={REGION_CODES.map((code) => ({ value: code, label: t.regions[code] }))}
        error={fieldError("region")}
        required
      />
      <PasswordField
        label={t.auth.password}
        hint={t.auth.passwordHint}
        autoComplete="new-password"
        value={form.password}
        onChange={set("password")}
        error={fieldError("password")}
        showLabel={t.auth.showPassword}
        hideLabel={t.auth.hidePassword}
        required
      />

      <Button type="submit" size="lg" block loading={loading}>
        {telegram ? t.auth.continue : sms ? t.auth.getCode : t.auth.registerButton}
      </Button>
      </div>

      <p className="text-center text-[13px] leading-relaxed text-muted">
        {consent[0]}
        <Link href="/terms" target="_blank" className="font-semibold text-text hover:underline">
          {t.landing.consentTerms}
        </Link>
        {consent[1]}
        <Link href="/privacy" target="_blank" className="font-semibold text-text hover:underline">
          {t.landing.consentPrivacy}
        </Link>
        {consent[2]}
      </p>

      <p className="text-center text-muted">
        {t.auth.haveAccount}{" "}
        <Link href={adding ? "/login?add=1" : next === "/" ? "/login" : `/login?next=${encodeURIComponent(next)}`} className="font-semibold text-accent hover:underline">
          {t.auth.toLogin}
        </Link>
      </p>
    </form>
  );
}
