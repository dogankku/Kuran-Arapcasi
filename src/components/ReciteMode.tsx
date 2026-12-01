"use client";
/**
 * "Ben okuyayım" modu — kullanıcının kendi tilavetini dinler, okuduğu kelimeyi
 * takip eder ve ezber hatalarını (yanlış / atlanan / fazladan kelime, atlanan
 * bölüm) işaretler. Tilawa (@tilawa/core) cihazda çalışır; ses hiçbir yere
 * gönderilmez. Model ilk kullanımda bir kez indirilir, sonra önbellekten gelir.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import type { CheckerEvent, EngineEvent, Microphone, Tilawa, TilawaSession, TrackerState } from "@tilawa/core";
import { realWordIndices, type VerseText } from "@/lib/hatimApi";

export type ReciteStatus = "idle" | "loading" | "listening" | "stopping" | "done" | "error";

export const ERROR_LABELS: Record<string, string> = {
  wrong_word: "Yanlış kelime",
  omitted_word: "Atlanan kelime",
  added_word: "Fazladan kelime",
  skipped_passage: "Atlanan bölüm",
};

// Model tek sefer yüklenir, sayfa boyunca paylaşılır
let tilawaPromise: Promise<Tilawa> | null = null;
function loadTilawa(onProgress: (fraction: number) => void): Promise<Tilawa> {
  if (!tilawaPromise) {
    tilawaPromise = import("@tilawa/core/web")
      .then(m => m.createTilawa({ tier: "auto", onProgress: p => onProgress(p.fraction) }))
      .catch(e => { tilawaPromise = null; throw e; });
  }
  return tilawaPromise;
}

function describeError(e: unknown): string {
  const err = e as { name?: string; reason?: string; message?: string };
  if (err?.reason === "denied") return "Mikrofon izni verilmedi. Tarayıcı ayarlarından bu siteye mikrofon izni verip tekrar dene.";
  if (err?.reason === "unavailable") return "Mikrofon bulunamadı ya da başka bir uygulama kullanıyor.";
  if (err?.reason === "insecure-context") return "Mikrofon sadece güvenli (https) bağlantıda çalışır.";
  if (err?.name === "ModelBudgetError") return "Bu cihazın belleği okuma modeli için yetersiz.";
  if (err?.name === "TilawaLoadError" || err?.name === "ModelIntegrityError")
    return "Okuma modeli indirilemedi. İnternet bağlantını kontrol edip tekrar dene.";
  return `Bir sorun oluştu: ${err?.message ?? String(e)}`;
}

export function useRecitation({
  surahNum, verses, onVerseChange,
}: {
  surahNum: number;
  verses: VerseText[];
  onVerseChange: (n: number) => void;
}) {
  const [status, setStatus]     = useState<ReciteStatus>("idle");
  const [progress, setProgress] = useState(0);
  const [tracker, setTracker]   = useState<TrackerState>("acquiring");
  const [level, setLevel]       = useState(0);
  const [mistakes, setMistakes] = useState<CheckerEvent[]>([]);
  const [error, setError]       = useState("");

  const sessionRef  = useRef<TilawaSession | null>(null);
  const micRef      = useRef<Microphone | null>(null);
  const versesRef   = useRef(verses);
  const currentRef  = useRef<HTMLElement | null>(null);
  const lastAyahRef = useRef(0);
  const checksRef   = useRef<Map<string, CheckerEvent>>(new Map());
  const onVerseRef  = useRef(onVerseChange);
  versesRef.current = verses;
  onVerseRef.current = onVerseChange;

  const elFor = useCallback((ayah: number, word: number): HTMLElement | null => {
    const v = versesRef.current.find(x => x.n === ayah);
    if (!v) return null;
    const idx = realWordIndices(v.words)[word - 1];
    if (idx === undefined) return null;
    return document.querySelector<HTMLElement>(`[data-word-key="${ayah}-${idx}"]`);
  }, []);

  const clearMarks = useCallback(() => {
    document.querySelectorAll<HTMLElement>("[data-recite]").forEach(e => e.removeAttribute("data-recite"));
    currentRef.current = null;
  }, []);

  const handleEvent = useCallback((e: EngineEvent) => {
    if (e.type === "position") {
      setTracker(e.state);
      const w = e.observed[0]?.word;
      if (!w || (e.state !== "locked" && e.state !== "ambiguous")) return;
      const el = elFor(w.ayah, w.word);
      if (!el || el === currentRef.current) return;
      const prev = currentRef.current;
      if (prev && prev.dataset.recite === "current") prev.dataset.recite = "done";
      if (!el.dataset.recite || el.dataset.recite === "done") el.dataset.recite = "current";
      currentRef.current = el;
      if (w.ayah !== lastAyahRef.current) { lastAyahRef.current = w.ayah; onVerseRef.current(w.ayah); }
      return;
    }
    if (e.type === "checker") {
      checksRef.current.set(e.id, e);
      const el = elFor(e.location.ayah, e.location.word);
      if (el) {
        if (e.state === "suspected") el.dataset.recite = "suspect";
        else if (e.state === "confirmed") el.dataset.recite = e.errorClass === "omitted_word" || e.errorClass === "skipped_passage" ? "omitted" : "wrong";
        else el.dataset.recite = "done"; // resolved (kendini düzeltti) / uncertain
      }
      setMistakes([...checksRef.current.values()].filter(c => c.state === "confirmed"));
    }
  }, [elFor]);

  const stop = useCallback(async () => {
    const mic = micRef.current, session = sessionRef.current;
    micRef.current = null;
    if (!session) { setStatus("idle"); return; }
    setStatus("stopping");
    try {
      if (mic) await mic.stop(); else await session.end();
    } catch { /* oturum zaten bitmiş olabilir */ }
    const final = session.mistakes();
    setMistakes(final);
    final.forEach(c => {
      const el = elFor(c.location.ayah, c.location.word);
      if (el) el.dataset.recite = c.errorClass === "omitted_word" || c.errorClass === "skipped_passage" ? "omitted" : "wrong";
    });
    if (currentRef.current?.dataset.recite === "current") currentRef.current.dataset.recite = "done";
    session.dispose();
    sessionRef.current = null;
    setLevel(0);
    setStatus("done");
  }, [elFor]);

  const start = useCallback(async (fromAyah: number) => {
    if (!versesRef.current.length) return;
    setError(""); setMistakes([]); checksRef.current = new Map();
    clearMarks(); lastAyahRef.current = 0; setTracker("acquiring");
    try {
      setStatus("loading");
      const tilawa = await loadTilawa(f => setProgress(f));
      const session = tilawa.startMemorization(
        { surah: surahNum, fromAyah, toAyah: versesRef.current.length },
        { confirm: { after: "next-word" } },
      );
      sessionRef.current = session;
      session.subscribe(handleEvent);
      micRef.current = await tilawa.listen(session, {
        onLevel: db => setLevel(Math.max(0, Math.min(1, (db + 60) / 50))),
        onError: err => { setError(describeError(err)); setStatus("error"); },
      });
      setStatus("listening");
    } catch (e) {
      sessionRef.current?.dispose();
      sessionRef.current = null;
      setError(describeError(e));
      setStatus("error");
    }
  }, [surahNum, handleEvent, clearMarks]);

  const reset = useCallback(() => {
    clearMarks(); setMistakes([]); setError(""); setStatus("idle");
  }, [clearMarks]);

  // Sure değişince ya da ekrandan çıkınca dinlemeyi kapat
  useEffect(() => {
    return () => {
      const mic = micRef.current, session = sessionRef.current;
      micRef.current = null; sessionRef.current = null;
      mic?.stop().catch(() => {});
      session?.dispose();
    };
  }, [surahNum]);
  useEffect(() => { reset(); }, [surahNum, reset]);

  return { status, progress, tracker, level, mistakes, error, start, stop, reset, elFor };
}

const TRACKER_TEXT: Record<TrackerState, string> = {
  acquiring: "Dinliyorum… seçili ayetten okumaya başla",
  locked: "Takip ediyorum",
  ambiguous: "Yerini netleştiriyorum…",
  lost: "Yerini kaybettim, okumaya devam et",
};

export function RecitePanel({
  rec, currentVerse, onClose, onJump,
}: {
  rec: ReturnType<typeof useRecitation>;
  currentVerse: number;
  onClose: () => void;
  onJump: (ayah: number) => void;
}) {
  const { status } = rec;
  return (
    <div className="flex flex-col gap-3" aria-live="polite">
      {status === "idle" && (
        <div className="flex flex-col gap-2">
          <p className="text-[13px] text-stone-300 text-center leading-snug">
            Sesli oku: okuduğun kelime yeşil çerçeveyle takip edilir, hatalar kırmızıyla işaretlenir.
          </p>
          <button onClick={() => rec.start(currentVerse)}
            className="duo-btn-green min-h-12 rounded-2xl font-semibold flex items-center justify-center gap-2">
            <MicIcon /> {currentVerse}. ayetten başla
          </button>
          <details className="text-[11px] text-stone-500 text-center leading-snug">
            <summary className="cursor-pointer min-h-6">Nasıl çalışır?</summary>
            İlk kullanımda okuma modeli indirilir (telefonda ~25 MB, bilgisayarda ~70 MB), sonra internetsiz çalışır. Sesin cihazından çıkmaz.
            Şimdilik ezber hatalarını yakalar; tecvid ve telaffuz kontrolü yapmaz. Çok hızlı (hadr) okuma ve çocuk sesleri henüz desteklenmiyor.
          </details>
        </div>
      )}

      {status === "loading" && (
        <div className="flex flex-col gap-2">
          <div className="flex justify-between text-xs text-stone-400">
            <span>Okuma modeli hazırlanıyor…</span><span>%{Math.round(rec.progress * 100)}</span>
          </div>
          <div className="duo-progress-track" style={{ height: "0.5rem" }}>
            <div className="duo-progress-fill" style={{ width: `${Math.max(3, rec.progress * 100)}%` }} />
          </div>
          <p className="text-[11px] text-stone-500 text-center">Bu sadece ilk seferde uzun sürer. Mikrofon izni istenince “İzin ver”e dokun.</p>
        </div>
      )}

      {(status === "listening" || status === "stopping") && (
        <div className="flex items-center gap-3">
          <button onClick={rec.stop} disabled={status === "stopping"} aria-label="Okumayı bitir"
            className="relative w-14 h-14 shrink-0 rounded-full flex items-center justify-center text-[#FFFBF2] disabled:opacity-60"
            style={{ background: "var(--duo-red)" }}>
            <span aria-hidden className="absolute inset-0 rounded-full"
              style={{ boxShadow: `0 0 0 ${4 + rec.level * 10}px rgba(178,58,46,.18)`, transition: "box-shadow .12s" }} />
            <span className="w-4 h-4 rounded-[3px] bg-[#FFFBF2]" />
          </button>
          <div className="flex-1 min-w-0">
            <div className="text-sm font-semibold">{status === "stopping" ? "Bitiriliyor…" : TRACKER_TEXT[rec.tracker]}</div>
            <div className="text-xs text-stone-500">
              {rec.mistakes.length ? `${rec.mistakes.length} hata işaretlendi` : "Şu ana kadar hata yok"} · bitirmek için kırmızı düğmeye dokun
            </div>
          </div>
        </div>
      )}

      {status === "done" && (
        <div className="flex flex-col gap-2">
          <div className="text-sm font-semibold text-center">
            {rec.mistakes.length === 0
              ? "Mâşâallah, hata bulunmadı."
              : `${rec.mistakes.length} hata bulundu. Üzerine dokunarak o ayete git.`}
          </div>
          {rec.mistakes.length > 0 && (
            <ul className="max-h-36 overflow-y-auto flex flex-col gap-1.5">
              {rec.mistakes.map(m => (
                <li key={m.id}>
                  <button onClick={() => onJump(m.location.ayah)}
                    className="w-full flex items-center justify-between gap-2 text-left text-sm rounded-xl px-3 min-h-10 bg-[#FFFBF2] border border-[#E3D3AE] hover:border-[#B23A2E]">
                    <span className="text-[#8A2C22] font-medium">{ERROR_LABELS[m.errorClass] ?? m.errorClass}</span>
                    <span className="text-stone-500 text-xs">{m.location.ayah}. ayet, {m.location.word}. kelime</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          <div className="grid grid-cols-2 gap-2">
            <button onClick={() => rec.start(currentVerse)} className="duo-btn-green min-h-11 rounded-xl text-sm font-semibold">Tekrar oku</button>
            <button onClick={() => { rec.reset(); onClose(); }} className="duo-btn-outline min-h-11 rounded-xl text-sm font-semibold">Hafızı dinle</button>
          </div>
        </div>
      )}

      {status === "error" && (
        <div className="flex flex-col gap-2">
          <p className="text-sm text-[#8A2C22] text-center">{rec.error}</p>
          <div className="grid grid-cols-2 gap-2">
            <button onClick={() => rec.start(currentVerse)} className="duo-btn-green min-h-11 rounded-xl text-sm font-semibold">Tekrar dene</button>
            <button onClick={() => { rec.reset(); onClose(); }} className="duo-btn-outline min-h-11 rounded-xl text-sm font-semibold">Vazgeç</button>
          </div>
        </div>
      )}

      <p className="text-[10px] text-stone-500 text-center">
        Okuma takibi: <a href="https://tilawa.dev" target="_blank" rel="noopener noreferrer" className="underline">Tilawa</a> (MIT, model CC BY 4.0)
      </p>
    </div>
  );
}

export function MicIcon({ size = 18 }: { size?: number }) {
  return (
    <svg aria-hidden width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5 11a7 7 0 0 0 14 0" /><path d="M12 18v3" />
    </svg>
  );
}

