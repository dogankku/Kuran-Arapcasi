"use client";
// Uygulama genelinde kullanılan küçük parçalar.
import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { arabicVoice, playUrls, recitationOf, speakOnDevice, stopAudio, type PlayResult } from "@/lib/audio";
import { imgSrc } from "@/lib/asset";
import type { Word } from "@/data/types";
import Icon from "@/components/Icon";

// ─── Arapça metin ───────────────────────────────────────────────────────────

/** Tek başına duran Arapça. `word` tek kelimeler için daha koyu yazar. */
export function Ar({ children, word = false, className = "" }: { children: ReactNode; word?: boolean; className?: string }) {
  return <span lang="ar" dir="rtl" className={`ar ${word ? "ar-word" : ""} ${className}`}>{children}</span>;
}

const ARABIC_RUN = /([\u0600-\u06FF\u200D](?:[\u0600-\u06FF\u200D ]*[\u0600-\u06FF\u200D])?)/g;
/** Türkçe açıklamaların içindeki Arapça parçaları okunur boyda ve doğru yönde gösterir. */
export function Rich({ text }: { text: string }) {
  return <>{text.split(ARABIC_RUN).map((part, i) => (i % 2 ? <bdi key={i} lang="ar" className="ar-in">{part}</bdi> : part))}</>;
}

// ─── Dinle düğmesi ──────────────────────────────────────────────────────────

// Cihazdaki sesler geç yüklenir; bütün düğmeler aynı dinleyiciyi kullanır.
let voiceKnown = false;
let watching = false;
const listeners = new Set<() => void>();
const subscribeVoices = (notify: () => void) => {
  listeners.add(notify);
  if (!watching) {
    watching = true;
    const update = () => { voiceKnown = true; listeners.forEach(listener => listener()); };
    window.speechSynthesis?.addEventListener?.("voiceschanged", update);
    setTimeout(update, 1500); // ses listesi boşsa bazı tarayıcılar hiç haber vermez
  }
  return () => { listeners.delete(notify); };
};
/** Cihazda Arapça ses var mı? undefined: henüz bilinmiyor. */
function useDeviceVoice(): boolean | undefined {
  const state = useSyncExternalStore(subscribeVoices, () => (arabicVoice() ? "var" : voiceKnown ? "yok" : "?"), () => "?");
  return state === "?" ? undefined : state === "var";
}

/**
 * Önce hafız kaydını çalar. Kaydı olmayan parçada cihazın Arapça sesi kullanılır ve bu belirtilir;
 * cihazda Arapça ses yoksa düğme gösterilmez.
 */
export function Listen({ text, urls, label = "Dinle", big = false, compact = false }: {
  text?: string; urls?: readonly string[]; label?: string; big?: boolean;
  /** Yalnız simge: liste satırları için */
  compact?: boolean;
}) {
  const recorded = urls ?? (text ? recitationOf(text) : null);
  const deviceVoice = useDeviceVoice();
  const [state, setState] = useState<"idle" | "playing" | "error">("idle");
  const alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  if (!recorded && (!text || deviceVoice === false)) return null;

  const toggle = (event: React.MouseEvent) => {
    event.stopPropagation();
    if (state === "playing") { stopAudio(); return; }
    setState("playing");
    const done = (result: PlayResult) => { if (alive.current) setState(result === "hata" ? "error" : "idle"); };
    if (recorded) playUrls(recorded, done);
    else speakOnDevice(text!, done);
  };
  const title = state === "error" ? "Ses açılamadı" : recorded ? "Hafız kaydı" : "Kayıt yok: cihazın sesiyle okunur";
  if (compact) {
    return (
      <button type="button" onClick={toggle} title={title} aria-label={state === "playing" ? "Durdur" : `${label}${recorded ? "" : " (cihaz sesi)"}`}
        className={`w-11 h-11 shrink-0 rounded-full border flex items-center justify-center ${state === "playing" ? "bg-leaf text-paper border-leaf" : state === "error" ? "text-brick border-brick" : "text-leaf border-line bg-paper"} ${recorded ? "" : "border-dashed"}`}>
        <Icon name={state === "playing" ? "ses" : state === "error" ? "sessiz" : "play"} />
      </button>
    );
  }
  return (
    <button type="button" onClick={toggle} title={title}
      className={`chip ${big ? "!min-h-12 !px-5 !text-base" : ""} ${state === "playing" ? "chip-on" : "!text-leaf"}`}>
      <Icon name={state === "playing" ? "ses" : "play"} />
      <span>{state === "error" ? "Ses açılamadı" : state === "playing" ? "Durdur" : recorded ? label : `${label} (cihaz sesi)`}</span>
    </button>
  );
}

// ─── Göstergeler ────────────────────────────────────────────────────────────

export function Bar({ value, tone, label }: { value: number; tone?: "gold"; label?: string }) {
  const width = Math.max(0, Math.min(100, value));
  return (
    <div className="bar" data-tone={tone} role="progressbar" aria-valuenow={Math.round(width)} aria-valuemin={0} aria-valuemax={100} aria-label={label}>
      <span style={{ width: `${width}%` }} />
    </div>
  );
}

/** Halka: koyu yay öğrenilen, açık yay çalışılmakta olan payı gösterir. */
export function Ring({ known, studied, text, size = 92 }: { known: number; studied: number; text: string; size?: number }) {
  const length = 2 * Math.PI * 38;
  const arc = (share: number) => `${Math.max(0, Math.min(1, share)) * length} ${length}`;
  return (
    <svg role="img" aria-label={`Kur'an'daki kelimelerin ${text} kadarını tanıyorsun`} width={size} height={size} viewBox="0 0 92 92" className="shrink-0">
      <circle cx="46" cy="46" r="38" fill="none" stroke="#EDE2C8" strokeWidth="8" />
      <circle cx="46" cy="46" r="38" fill="none" stroke="#9CC9B6" strokeWidth="8" strokeDasharray={arc(studied)} transform="rotate(-90 46 46)" />
      <circle cx="46" cy="46" r="38" fill="none" stroke="var(--color-leaf)" strokeWidth="8" strokeDasharray={arc(known)} transform="rotate(-90 46 46)" />
      <text x="46" y="53" textAnchor="middle" fontFamily="var(--font-display)" fontSize="23" fontWeight="700" fill="var(--color-leaf)" style={{ fontVariantNumeric: "lining-nums" }}>{text}</text>
    </svg>
  );
}

export function Empty({ icon = "yildiz8", title, children }: { icon?: Parameters<typeof Icon>[0]["name"]; title: string; children?: ReactNode }) {
  return (
    <div className="card-soft p-8 text-center">
      <div className="text-4xl text-gold mb-2"><Icon name={icon} /></div>
      <div className="font-semibold">{title}</div>
      {children && <div className="text-muted text-sm mt-1.5 max-w-md mx-auto leading-relaxed">{children}</div>}
    </div>
  );
}

/** Kelimenin resmi; resmi yoksa kelimenin kendisi süsleme olarak yazılır. */
export function WordArt({ word, className = "" }: { word: Word; className?: string }) {
  if (word.art) {
    return (
      <div className={`flex items-center justify-center overflow-hidden ${className}`} style={{ background: "#0B1512" }}>
        <img src={imgSrc(`/art/${word.art}.webp`)} alt="" loading="lazy" decoding="async" className="h-full w-full object-contain" />
      </div>
    );
  }
  return (
    <div aria-hidden className={`relative flex items-center justify-center overflow-hidden bg-leaf ${className}`}>
      <div className="mushaf-pattern absolute inset-0" style={{ opacity: .22, maskImage: "none", WebkitMaskImage: "none" }} />
      <Ar word className="relative text-5xl text-[#F1E7CF]">{word.arabic}</Ar>
    </div>
  );
}

// ─── Pencere ────────────────────────────────────────────────────────────────

export function Sheet({ open, onClose, label, children }: { open: boolean; onClose: () => void; label: string; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);
  return (
    <dialog ref={ref} className="sheet" aria-label={label} onClose={onClose}
      onClick={event => { if (event.target === ref.current) onClose(); }}>
      {open && children}
    </dialog>
  );
}

export function SheetClose({ onClose }: { onClose: () => void }) {
  return (
    <button type="button" onClick={onClose} aria-label="Kapat" className="btn btn-soft !p-0 w-11 shrink-0 !rounded-full"><Icon name="carpi" /></button>
  );
}

/** "Daha fazla göster" ile büyüyen liste uzunluğu */
export function usePaged(total: number, size: number, resetKey: string): { shown: number; more: (() => void) | null } {
  const [state, setState] = useState({ key: resetKey, count: size });
  const count = state.key === resetKey ? state.count : size;
  return { shown: Math.min(total, count), more: count < total ? () => setState({ key: resetKey, count: count + size }) : null };
}
