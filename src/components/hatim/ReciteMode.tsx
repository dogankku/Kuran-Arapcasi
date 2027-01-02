"use client";
/**
 * "Ben okuyayım" modu — kullanıcının kendi tilavetini dinler, okuduğu kelimeyi
 * takip eder ve ezber hatalarını (yanlış / atlanan / fazladan kelime, atlanan
 * bölüm) işaretler. İstenirse harf, hareke ve uzatmalara da bakar; bunlar hata
 * değil "bir daha dinle" notudur. Tilawa (@tilawa/core) cihazda çalışır; ses
 * hiçbir yere gönderilmez. Model ilk kullanımda indirilir, sonra önbellekten gelir.
 *
 * Ölçüm (Ocak 2027): üç hafızın sekiz suresinde (111 ayet) yanlış alarm yok; atlanan
 * ayet ve kelime yakalanıyor, kesilen uzatma yakalanıyor; tek hareke ve ayn/hemze
 * değişikliği kaçabiliyor. Bu yüzden sonuç "hata bulunmadı" der, "kusursuz" demez.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { CheckerEvent, EngineEvent, Microphone, PronunciationErrorClass, Tilawa, TilawaSession, TrackerState } from "@tilawa/core";
import type { Verse } from "@/lib/quranData";
import { wordUrl } from "@/lib/audio";
import { Ar, Bar, Listen, Rich } from "@/components/ui";
import Icon from "@/components/Icon";

export type ReciteStatus = "idle" | "loading" | "listening" | "stopping" | "done" | "error";

export const ERROR_LABELS: Record<string, string> = {
  wrong_word: "Yanlış kelime",
  omitted_word: "Atlanan kelime",
  added_word: "Fazladan kelime",
  skipped_passage: "Atlanan bölüm",
};

/** Telaffuz notunda karışan harf ikilisi; derste okunduysa hocanın "karıştırdıkların" çalışmasına girer */
export const LETTER_PAIRS: Partial<Record<PronunciationErrorClass, [string, string]>> = {
  consonant_h_ha: ["ح", "ه"], consonant_ain_hamza: ["ع", "ء"], consonant_sad_sin: ["ص", "س"], consonant_dad_dal: ["ض", "د"],
  consonant_ta_ta: ["ط", "ت"], consonant_qaf_kaf: ["ق", "ك"], consonant_dhal_zay: ["ذ", "ز"], consonant_tha_sin: ["ث", "س"],
  consonant_zha_dhal: ["ظ", "ذ"], consonant_kha_ha: ["خ", "ح"], consonant_shin_sin: ["ش", "س"],
};
const VOICE_LABELS: Partial<Record<PronunciationErrorClass, string>> = {
  short_vowel: "Hareke farklı duyuldu", long_vowel: "Uzun ses farklı duyuldu", vowel_length: "Uzatma süresi farklı", consonant_other: "Bir harf farklı duyuldu",
  missing_shadda: "Şedde belirgin değil", madd_natural: "Uzatma süresine dikkat", tafkheem: "Kalın ve ince okunuşa dikkat", ghunna: "Gunneyi (genizden sesi) tut", qalqalah: "Kalkaleye dikkat",
};
export function noteLabel(note: CheckerEvent): string {
  const kind = note.errorClass as PronunciationErrorClass;
  const pair = LETTER_PAIRS[kind];
  if (pair) return `${pair[0]} ile ${pair[1]} karışmış olabilir`;
  if (kind === "madd_natural" && note.madd) return note.madd.direction === "short" ? "Uzatma kısa kaldı" : "Uzatma fazla tutuldu";
  return VOICE_LABELS[kind] ?? "Okunuşuna bir daha bak";
}
const isNote = (c: CheckerEvent) => !(c.errorClass in ERROR_LABELS);
const markOf = (c: CheckerEvent) => (isNote(c) ? "suspect" : c.errorClass === "omitted_word" || c.errorClass === "skipped_passage" ? "omitted" : "wrong");

const VOICE_KEY = "ayet-telaffuz";
const voiceOn = () => { try { return localStorage.getItem(VOICE_KEY) !== "kapali"; } catch { return true; } };

// Model tek sefer yüklenir, sayfa boyunca paylaşılır
let tilawaPromise: Promise<Tilawa> | null = null;
function loadTilawa(onProgress: (fraction: number) => void): Promise<Tilawa> {
  if (!tilawaPromise) {
    tilawaPromise = import("@tilawa/core/web")
      // Kullanım sayımı kapalı: cihazdan hiçbir bilgi gönderilmez
      .then(m => m.createTilawa({ telemetry: false, onProgress: p => onProgress(p.fraction) }))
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
    return "Okuma modeli indirilemedi. İnternet bağlantını kontrol edip tekrar dene. Sürekli oluyorsa model sunucusu değişmiş olabilir; sitenin güncellenmesi gerekir.";
  return `Bir sorun oluştu: ${err?.message ?? String(e)}`;
}

export function useRecitation({
  surahNum, verses, onVerseChange,
}: {
  surahNum: number;
  verses: Verse[];
  onVerseChange: (n: number) => void;
}) {
  const [status, setStatus]     = useState<ReciteStatus>("idle");
  const [progress, setProgress] = useState(0);
  const [tracker, setTracker]   = useState<TrackerState>("acquiring");
  const [level, setLevel]       = useState(0);
  const [found, setFound]       = useState<CheckerEvent[]>([]);
  const [error, setError]       = useState("");
  const [voice, setVoice]       = useState(true);
  useEffect(() => setVoice(voiceOn()), []);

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
    return document.querySelector<HTMLElement>(`[data-word-key="${ayah}-${word - 1}"]`);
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
        // "suspected" gösterilmez: motor şüphesinin yarısını kendisi geri alır
        if (e.state === "confirmed") el.dataset.recite = markOf(e);
        else if (e.state !== "suspected") el.dataset.recite = "done"; // kendini düzeltti ya da karar verilemedi
      }
      setFound([...checksRef.current.values()].filter(c => c.state === "confirmed"));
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
    setFound(final);
    final.forEach(c => {
      const el = elFor(c.location.ayah, c.location.word);
      if (el) el.dataset.recite = markOf(c);
    });
    if (currentRef.current?.dataset.recite === "current") currentRef.current.dataset.recite = "done";
    session.dispose();
    sessionRef.current = null;
    setLevel(0);
    setStatus("done");
  }, [elFor]);

  const start = useCallback(async (fromAyah: number) => {
    if (!versesRef.current.length) return;
    setError(""); setFound([]); checksRef.current = new Map();
    clearMarks(); lastAyahRef.current = 0; setTracker("acquiring");
    try {
      setStatus("loading");
      const tilawa = await loadTilawa(f => setProgress(f));
      const session = tilawa.startMemorization(
        { surah: surahNum, fromAyah, toAyah: versesRef.current.length },
        { confirm: { after: "next-word" }, pronunciation: voiceOn() },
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
    clearMarks(); setFound([]); setError(""); setStatus("idle");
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

  const changeVoice = useCallback((on: boolean) => {
    setVoice(on);
    try { localStorage.setItem(VOICE_KEY, on ? "acik" : "kapali"); } catch { /* kayıt kapalı */ }
  }, []);
  const mistakes = useMemo(() => found.filter(c => !isNote(c)), [found]);
  const notes = useMemo(() => found.filter(isNote), [found]);
  const textOf = (ayah: number, word: number): string => versesRef.current.find(v => v.n === ayah)?.words[word - 1]?.text ?? "";

  return { surahNum, status, progress, tracker, level, mistakes, notes, voice, changeVoice, textOf, error, start, stop, reset, elFor };
}

const TRACKER_TEXT: Record<TrackerState, string> = {
  acquiring: "Dinliyorum… seçili ayetten okumaya başla",
  locked: "Takip ediyorum",
  ambiguous: "Yerini netleştiriyorum…",
  lost: "Yerini kaybettim, okumaya devam et",
};

export function RecitePanel({
  rec, currentVerse, onClose, onJump, closeLabel = "Hafızı dinle",
}: {
  rec: ReturnType<typeof useRecitation>;
  currentVerse: number;
  onClose: () => void;
  onJump: (ayah: number) => void;
  closeLabel?: string;
}) {
  const { status } = rec;
  return (
    <div className="flex flex-col gap-3" aria-live="polite">
      {status === "idle" && (
        <div className="flex flex-col gap-2">
          <p className="text-sm text-soft text-center leading-snug">
            Sesli oku: okuduğun kelime yeşil çerçeveyle takip edilir, hatalar kırmızıyla işaretlenir.
          </p>
          <button onClick={() => rec.start(currentVerse)}
            className="btn btn-primary btn-big">
            <Icon name="mikrofon" /> {currentVerse}. ayetten başla
          </button>
          <label className="flex items-center justify-center gap-2.5 min-h-11 cursor-pointer text-sm">
            <input type="checkbox" checked={rec.voice} onChange={event => rec.changeVoice(event.target.checked)} className="w-5 h-5 accent-[var(--color-leaf)]" />
            Harf, hareke ve uzatmalara da bak (deneme)
          </label>
          <details className="text-sm text-muted text-center leading-snug">
            <summary className="cursor-pointer min-h-8">Nasıl çalışır?</summary>
            İlk kullanımda okuma modeli indirilir (yaklaşık 42 MB; kablosuz ağda yap), sonra önbellekten açılır. Sesin cihazından çıkmaz.
            Atlanan ve yanlış kelimeyi iyi yakalar; harf, hareke ve uzatma notları yanılabilir ve her kusuru yakalamaz: bir hocaya okumanın yerini tutmaz. Çok hızlı okuma ve çocuk sesleri henüz desteklenmiyor.
          </details>
        </div>
      )}

      {status === "loading" && (
        <div className="flex flex-col gap-2">
          <div className="flex justify-between text-xs text-muted">
            <span>Okuma modeli hazırlanıyor…</span><span>%{Math.round(rec.progress * 100)}</span>
          </div>
          <Bar value={Math.max(3, rec.progress * 100)} label="Model indiriliyor" />
          <p className="text-xs text-muted text-center">Bu sadece ilk seferde uzun sürer. Mikrofon izni istenince “İzin ver”e dokun.</p>
        </div>
      )}

      {(status === "listening" || status === "stopping") && (
        <div className="flex items-center gap-3">
          <button onClick={rec.stop} disabled={status === "stopping"} aria-label="Okumayı bitir"
            className="relative w-14 h-14 shrink-0 rounded-full flex items-center justify-center text-paper disabled:opacity-60"
            style={{ background: "var(--color-brick)" }}>
            <span aria-hidden className="absolute inset-0 rounded-full"
              style={{ boxShadow: `0 0 0 ${4 + rec.level * 10}px color-mix(in srgb, var(--color-brick) 20%, transparent)`, transition: "box-shadow .12s" }} />
            <span className="w-4 h-4 rounded-[3px] bg-paper" />
          </button>
          <div className="flex-1 min-w-0">
            <div className="text-sm font-semibold">{status === "stopping" ? "Bitiriliyor…" : TRACKER_TEXT[rec.tracker]}</div>
            <div className="text-xs text-muted">
              {rec.mistakes.length ? `${rec.mistakes.length} hata işaretlendi` : "Şu ana kadar hata yok"} · bitirmek için kırmızı düğmeye dokun
            </div>
          </div>
        </div>
      )}

      {status === "done" && (
        <div className="flex flex-col gap-2">
          <div className="font-semibold text-center">
            {rec.mistakes.length ? `${rec.mistakes.length} hata bulundu. Üzerine dokunarak o ayete git.`
              : rec.notes.length ? "Kelimelerde hata bulunmadı." : "Mâşâallah, hata bulunmadı."}
          </div>
          {rec.mistakes.length > 0 && (
            <ul className="max-h-36 overflow-y-auto flex flex-col gap-1.5">
              {rec.mistakes.map(m => (
                <li key={m.id}>
                  <button onClick={() => onJump(m.location.ayah)}
                    className="w-full flex items-center justify-between gap-2 text-left text-sm rounded-xl px-3 min-h-10 bg-paper border border-line hover:border-brick">
                    <span className="text-brick-dark font-medium">{ERROR_LABELS[m.errorClass] ?? m.errorClass}</span>
                    <span className="text-muted text-xs">{m.location.ayah}. ayet, {m.location.word}. kelime</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          {rec.notes.length > 0 && (
            <div className="rounded-xl bg-honey px-3 py-2.5">
              <p className="text-sm text-bronze leading-snug mb-1.5">Şu kelimeleri hafızdan bir daha dinle; yanılmış olabilirim:</p>
              <ul className="max-h-40 overflow-y-auto grid gap-1.5">
                {rec.notes.map(n => (
                  <li key={n.id} className="flex items-center gap-2.5 rounded-xl bg-paper px-3 py-1">
                    <Ar word className="text-xl min-w-16">{rec.textOf(n.location.ayah, n.location.word)}</Ar>
                    <button type="button" onClick={() => onJump(n.location.ayah)} className="flex-1 min-w-0 text-start text-sm leading-snug"><Rich text={noteLabel(n)} /><span className="text-muted"> · {n.location.ayah}. ayet</span></button>
                    <Listen compact urls={[wordUrl([rec.surahNum, n.location.ayah, n.location.word])]} />
                  </li>
                ))}
              </ul>
            </div>
          )}
          <div className="grid grid-cols-2 gap-2">
            <button onClick={() => rec.start(currentVerse)} className="btn btn-primary">Tekrar oku</button>
            <button onClick={() => { rec.reset(); onClose(); }} className="btn btn-outline">{closeLabel}</button>
          </div>
        </div>
      )}

      {status === "error" && (
        <div className="flex flex-col gap-2">
          <p className="text-sm text-brick-dark text-center">{rec.error}</p>
          <div className="grid grid-cols-2 gap-2">
            <button onClick={() => rec.start(currentVerse)} className="btn btn-primary">Tekrar dene</button>
            <button onClick={() => { rec.reset(); onClose(); }} className="btn btn-outline">Vazgeç</button>
          </div>
        </div>
      )}

      <p className="text-xs text-muted text-center">
        Okuma takibi: <a href="https://tilawa.dev" target="_blank" rel="noopener noreferrer" className="underline">Tilawa</a> (MIT)
      </p>
    </div>
  );
}
