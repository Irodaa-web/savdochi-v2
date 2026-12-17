"use client";

import clsx from "clsx";
import { ArrowLeft, ArrowRight, ArrowUp, ArrowUpLeft, ArrowUpRight, Crosshair, Flag, Loader2, Navigation, RotateCcw, Volume2, VolumeX, X, type LucideIcon } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/Button";
import { fmt, useI18n } from "@/i18n/client";
import { maneuverText, spokenText, type ManeuverLang } from "@/lib/maneuvers";
import { distance, type LatLng, type MapEngine, type RouteInfo, type RouteStep } from "./engine";

type Phase = { state: "locating" | "routing" } | { state: "ready" | "navigating"; info: RouteInfo } | { state: "error"; text: string } | { state: "arrived" };

const ICONS: [RegExp, LucideIcon][] = [
  [/^arrive/, Flag],
  [/uturn/, RotateCcw],
  [/slight left|exit left/, ArrowUpLeft],
  [/slight right|exit right/, ArrowUpRight],
  [/left/, ArrowLeft],
  [/right/, ArrowRight],
];
const iconFor = (action: string): LucideIcon => ICONS.find(([re]) => re.test(action))?.[1] ?? ArrowUp;

/** Nuqtadan marshrut chizig'igacha eng yaqin masofa (metr) — yo'ldan chiqib ketganini bilish uchun. */
function offRoute(p: LatLng, path: LatLng[]): number {
  let best = Infinity;
  const step = Math.max(1, Math.floor(path.length / 400));
  for (let i = 0; i < path.length; i += step) best = Math.min(best, distance(p, path[i]!));
  return best;
}

/**
 * Saytning o'zida yo'l ko'rsatish: joriy joydan manzil(lar)gacha mashina marshruti xaritada, masofa va vaqt,
 * burilishlar ro'yxati; "Yo'lga chiqish" — joyni kuzatib, keyingi burilishni ekranda va ovozda aytib boradi.
 */
export function RouteNavigator({ engine, stops, title, onClose }: { engine: MapEngine; stops: LatLng[]; title: string; onClose: () => void }) {
  const { t, locale } = useI18n();
  const r = t.route;
  const [phase, setPhase] = useState<Phase>({ state: "locating" });
  const [next, setNext] = useState(1);
  const [toNext, setToNext] = useState(0);
  const [voice, setVoice] = useState(true);
  const [follow, setFollow] = useState(true);
  const watch = useRef<number | null>(null);
  const lock = useRef<{ release: () => Promise<void> } | null>(null);
  const state = useRef({ next: 1, near: false, off: 0, rerouteAt: 0, info: null as RouteInfo | null, voice: true, follow: true });
  state.current.voice = voice;
  state.current.follow = follow;

  const km = (m: number) => (m < 1000 ? fmt(r.m, { n: Math.max(10, Math.round(m / 10) * 10) }) : fmt(r.km, { n: (m / 1000).toFixed(m < 10_000 ? 1 : 0) }));
  const time = (s: number) => {
    const min = Math.max(1, Math.round(s / 60));
    return min < 60 ? fmt(r.min, { n: min }) : fmt(r.hour, { h: Math.floor(min / 60), m: min % 60 });
  };
  const lang = (locale === "ru" || locale === "en" ? locale : "uz") as ManeuverLang;

  /** Ovozda aytish: qurilmada o'zbek ovozi bo'lmasa — rus tilida. */
  const say = useCallback(
    (step: RouteStep, metres: number) => {
      if (!state.current.voice || typeof window === "undefined" || !("speechSynthesis" in window)) return;
      const voices = window.speechSynthesis.getVoices();
      const want = lang === "uz" ? "uz" : lang;
      const v = voices.find((x) => x.lang.toLowerCase().startsWith(want)) ?? (lang === "uz" ? voices.find((x) => x.lang.toLowerCase().startsWith("ru")) : undefined);
      const speakLang: ManeuverLang = v && v.lang.toLowerCase().startsWith("ru") && lang === "uz" ? "ru" : lang;
      const u = new SpeechSynthesisUtterance(spokenText(step.action, step.street, metres, speakLang));
      if (v) u.voice = v;
      u.lang = v?.lang ?? (speakLang === "uz" ? "uz-UZ" : speakLang === "ru" ? "ru-RU" : "en-US");
      window.speechSynthesis.cancel();
      window.speechSynthesis.speak(u);
    },
    [lang],
  );

  const build = useCallback(
    async (from: LatLng) => {
      if (!engine.route) return;
      setPhase({ state: "routing" });
      try {
        const info = await engine.route([from, ...stops]);
        state.current.info = info;
        state.current.next = 1;
        state.current.near = false;
        setNext(1);
        setToNext(info.steps[0]?.distance ?? 0);
        setPhase((p) => ({ state: p.state === "navigating" ? "navigating" : "ready", info }));
        return info;
      } catch {
        setPhase({ state: "error", text: r.failed });
      }
    },
    [engine, stops, r.failed],
  );

  // Boshlanish: joriy joyni aniqlab, marshrut tuziladi.
  useEffect(() => {
    if (!navigator.geolocation) {
      setPhase({ state: "error", text: r.geoDenied });
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const me = { lat: pos.coords.latitude, lng: pos.coords.longitude };
        engine.setMe?.(me);
        void build(me);
      },
      () => setPhase({ state: "error", text: r.geoDenied }),
      { enableHighAccuracy: true, timeout: 15_000 },
    );
    return () => {
      if (watch.current != null) navigator.geolocation.clearWatch(watch.current);
      void lock.current?.release().catch(() => undefined);
      if (typeof window !== "undefined" && "speechSynthesis" in window) window.speechSynthesis.cancel();
      engine.clearRoute?.();
      engine.setMe?.(null);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- bir marta, panel ochilganda
  }, []);

  function start(info: RouteInfo) {
    setPhase({ state: "navigating", info });
    // Telefonda: xarita ko'rinadi, keyingi burilish — ekran tepasida.
    if (window.matchMedia("(max-width: 1023px)").matches) document.querySelector<HTMLElement>("[data-map-root]")?.scrollIntoView({ behavior: "smooth", block: "center" });
    const first = info.steps[1] ?? info.steps[0];
    if (first) say(first, distance(info.steps[0]!.point, first.point));
    void (navigator as Navigator & { wakeLock?: { request: (t: "screen") => Promise<{ release: () => Promise<void> }> } }).wakeLock
      ?.request("screen")
      .then((l) => (lock.current = l))
      .catch(() => undefined);
    watch.current = navigator.geolocation.watchPosition(
      (pos) => {
        const me = { lat: pos.coords.latitude, lng: pos.coords.longitude };
        const s = state.current;
        const cur = s.info;
        engine.setMe?.(me);
        if (s.follow) engine.panTo(me, 17);
        if (!cur) return;
        const dest = cur.steps[cur.steps.length - 1]!;
        if (distance(me, dest.point) < 30) {
          setPhase({ state: "arrived" });
          say(dest, 0);
          if (watch.current != null) navigator.geolocation.clearWatch(watch.current);
          return;
        }
        // Keyingi burilishga yetib kelindi — navbatdagisiga o'tiladi.
        let i = s.next;
        while (i < cur.steps.length - 1 && distance(me, cur.steps[i]!.point) < 25) i++;
        const step = cur.steps[i]!;
        const toStep = distance(me, step.point);
        if (i !== s.next) {
          s.next = i;
          s.near = false;
          setNext(i);
          say(step, toStep);
        } else if (!s.near && toStep < 120) {
          s.near = true;
          say(step, toStep);
        }
        setToNext(toStep);
        // Yo'ldan chiqib ketilsa — marshrut qayta tuziladi (20 soniyada ko'pi bilan bir marta).
        s.off = offRoute(me, cur.path) > 70 ? s.off + 1 : 0;
        if (s.off >= 3 && Date.now() - s.rerouteAt > 20_000) {
          s.off = 0;
          s.rerouteAt = Date.now();
          void build(me);
        }
      },
      () => undefined,
      { enableHighAccuracy: true, maximumAge: 2000 },
    );
  }

  function stop() {
    if (watch.current != null) navigator.geolocation.clearWatch(watch.current);
    watch.current = null;
    void lock.current?.release().catch(() => undefined);
    if ("speechSynthesis" in window) window.speechSynthesis.cancel();
    if (phase.state === "navigating") setPhase({ state: "ready", info: phase.info });
  }

  const info = phase.state === "ready" || phase.state === "navigating" ? phase.info : null;
  const current = info?.steps[Math.min(next, info.steps.length - 1)];
  const CurrentIcon = current ? iconFor(current.action) : ArrowUp;

  return (
    <div className="sv-slide-up flex flex-col gap-3">
      <div className="flex items-start gap-3">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-blue-600 via-indigo-500 to-sky-400 text-white shadow-[var(--c-glow)]">
          <Navigation size={18} aria-hidden />
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate font-semibold">{title}</p>
          <p className="text-[13px] text-muted">{info ? fmt(r.summary, { distance: km(info.distance), duration: time(info.duration) }) : r.title}</p>
        </div>
        <button type="button" onClick={onClose} aria-label={t.common.close} className="flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-lg text-muted hover:bg-surface-2">
          <X size={16} aria-hidden />
        </button>
      </div>

      {(phase.state === "locating" || phase.state === "routing") && (
        <p className="flex items-center gap-2 rounded-xl bg-accent-soft px-3 py-2.5 text-[13px] font-medium text-accent">
          <Loader2 size={15} className="animate-spin" aria-hidden />
          {phase.state === "locating" ? r.locating : r.routing}
        </p>
      )}
      {phase.state === "error" && <p className="rounded-xl bg-danger-soft px-3 py-2.5 text-[13px] font-medium text-danger">{phase.text}</p>}
      {phase.state === "arrived" && (
        <p className="flex items-center gap-2 rounded-xl bg-success-soft px-3 py-2.5 text-[14px] font-semibold text-success">
          <Flag size={16} aria-hidden />
          {r.arrived}
        </p>
      )}

      {phase.state === "navigating" && current && (
        <div
          className="sv-slide-up flex items-center gap-3 rounded-2xl bg-gradient-to-br from-blue-600 via-indigo-600 to-sky-500 p-4 text-white shadow-[var(--c-shadow-lg)] max-lg:fixed max-lg:inset-x-3 max-lg:top-[4.5rem] max-lg:z-40"
          aria-live="assertive"
        >
          <span className="flex size-14 shrink-0 items-center justify-center rounded-2xl bg-white/15 ring-1 ring-white/25">
            <CurrentIcon size={30} aria-hidden />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-[22px] leading-tight font-bold">{km(toNext)}</p>
            <p className="text-[14px] leading-snug text-white/90 first-letter:uppercase">{maneuverText(current.action, current.street, lang)}</p>
          </div>
        </div>
      )}

      {info && (
        <>
          <div className="flex flex-wrap gap-2">
            {phase.state === "navigating" ? (
              <Button type="button" variant="secondary" onClick={stop} className="flex-1">
                <X size={16} aria-hidden />
                {r.stop}
              </Button>
            ) : (
              <Button type="button" onClick={() => start(info)} className="flex-1">
                <Navigation size={16} aria-hidden />
                {r.start}
              </Button>
            )}
            <button
              type="button"
              onClick={() => setVoice((v) => !v)}
              aria-pressed={voice}
              aria-label={voice ? r.voiceOn : r.voiceOff}
              title={voice ? r.voiceOn : r.voiceOff}
              className={clsx("flex size-10 cursor-pointer items-center justify-center rounded-xl border transition-colors", voice ? "border-accent/40 bg-accent-soft text-accent" : "border-line text-muted")}
            >
              {voice ? <Volume2 size={17} aria-hidden /> : <VolumeX size={17} aria-hidden />}
            </button>
            {phase.state === "navigating" && (
              <button
                type="button"
                onClick={() => setFollow((v) => !v)}
                aria-pressed={follow}
                aria-label={r.follow}
                title={r.follow}
                className={clsx("flex size-10 cursor-pointer items-center justify-center rounded-xl border transition-colors", follow ? "border-accent/40 bg-accent-soft text-accent" : "border-line text-muted")}
              >
                <Crosshair size={17} aria-hidden />
              </button>
            )}
          </div>

          <div className="flex flex-col gap-1">
            <p className="text-[12px] font-semibold tracking-wide text-muted uppercase">{r.steps}</p>
            <ol className="-mx-1 flex max-h-72 flex-col overflow-y-auto">
              {info.steps.slice(1).map((s, i) => {
                const Icon = iconFor(s.action);
                const active = phase.state === "navigating" && i + 1 === next;
                return (
                  <li key={i} className={clsx("flex items-center gap-3 rounded-xl px-1.5 py-2 text-[13px] transition-colors", active && "bg-accent-soft")}>
                    <span className={clsx("flex size-8 shrink-0 items-center justify-center rounded-lg", active ? "bg-accent text-accent-fg" : "bg-surface-2 text-muted")}>
                      <Icon size={16} aria-hidden />
                    </span>
                    <span className="min-w-0 flex-1 first-letter:uppercase">{maneuverText(s.action, s.street, lang)}</span>
                    {i + 1 < info.steps.length - 1 && <span className="shrink-0 text-[12px] text-muted tabular-nums">{km(info.steps[i + 1]!.distance)}</span>}
                  </li>
                );
              })}
            </ol>
          </div>
          <p className="text-[11.5px] text-muted">{r.note}</p>
        </>
      )}
    </div>
  );
}
