"use client";
// Alıştırma ekranı: hoca dersleri, tekrar, test ve eksik çalışması aynı ekranı kullanır.
import { useCallback, useEffect, useRef, useState } from "react";
import type { Drill } from "@/lib/tutor";
import { playUrls, stopAudio } from "@/lib/audio";
import { Ar, Bar, Listen, Rich } from "@/components/ui";
import Icon from "@/components/Icon";

const SOUND_KEY = "ayet-otomatik-ses";
const soundOn = () => { try { return localStorage.getItem(SOUND_KEY) !== "kapali"; } catch { return true; } };

export type DrillResult = { correct: number; total: number; wrong: Drill[] };

export function DrillRunner({ drills, onAnswer, onFinish, allowSkip = true }: {
  drills: Drill[];
  onAnswer: (drill: Drill, correct: boolean) => void;
  onFinish: (result: DrillResult) => void;
  /** "Bilmiyorum" düğmesi gösterilsin mi */
  allowSkip?: boolean;
}) {
  // Yanlış yapılanlar sona bir kez daha eklenir; puan yalnız ilk denemelerden hesaplanır.
  const [queue, setQueue] = useState<{ drill: Drill; again: boolean }[]>(() => drills.map(drill => ({ drill, again: false })));
  const [index, setIndex] = useState(0);
  const [picked, setPicked] = useState<string | null>(null);
  const [score, setScore] = useState<{ correct: number; wrong: Drill[] }>({ correct: 0, wrong: [] });
  const [sound, setSound] = useState(true);
  const nextButton = useRef<HTMLButtonElement>(null);
  const feedback = useRef<HTMLDivElement>(null);

  useEffect(() => { setSound(soundOn()); return stopAudio; }, []);

  const current = queue[index];
  const drill = current?.drill;
  const listening = !!drill && !!drill.audio && drill.prompt.includes("Dinle");

  useEffect(() => {
    if (listening && drill?.audio) playUrls(drill.audio);
  // Yalnız soru değişince çalınır
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [index]);

  const choose = useCallback((option: string) => {
    if (picked !== null || !drill) return;
    const correct = option === drill.answer;
    setPicked(option);
    if (!current.again) {
      onAnswer(drill, correct);
      setScore(s => (correct ? { ...s, correct: s.correct + 1 } : { ...s, wrong: [...s.wrong, drill] }));
      if (!correct) setQueue(q => [...q, { drill, again: true }]);
    }
    if (sound && drill.audio && !listening) playUrls(drill.audio);
  }, [picked, drill, current, onAnswer, sound, listening]);

  const next = useCallback(() => {
    stopAudio();
    if (index + 1 >= queue.length) {
      onFinish({ correct: score.correct, total: drills.length, wrong: score.wrong });
      return;
    }
    setPicked(null);
    setIndex(index + 1);
    window.scrollTo({ top: 0 });
  }, [index, queue.length, onFinish, score, drills.length]);

  useEffect(() => {
    if (picked === null) return;
    nextButton.current?.focus({ preventScroll: true });
    feedback.current?.scrollIntoView({ block: "nearest", behavior: "smooth" }); // açıklama seçenekleri örtmeden görünür
  }, [picked]);
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const n = Number(event.key);
      if (drill && picked === null && n >= 1 && n <= drill.options.length && !(event.target instanceof HTMLInputElement)) choose(drill.options[n - 1]);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [drill, picked, choose]);

  if (!drill) return null;
  const correct = picked === drill.answer;

  return (
    <div>
      <div className="flex items-center gap-3 mb-4">
        <div className="flex-1"><Bar value={(index / queue.length) * 100} label="Soru ilerlemesi" /></div>
        <span className="text-muted text-sm tabular-nums">{index + 1}/{queue.length}</span>
        <button type="button" aria-pressed={sound} title={sound ? "Cevaptan sonra ses çalınıyor" : "Cevaptan sonra ses kapalı"}
          onClick={() => setSound(on => { try { localStorage.setItem(SOUND_KEY, on ? "kapali" : "acik"); } catch { /* kayıt kapalı */ } return !on; })}
          className={`w-10 h-10 rounded-full flex items-center justify-center ${sound ? "text-leaf bg-mint" : "text-muted bg-sand"}`}>
          <Icon name={sound ? "ses" : "sessiz"} />
          <span className="sr-only">Cevaptan sonra sesi çal</span>
        </button>
      </div>

      <p className="font-semibold mb-3">{current.again && <span className="tag tag-gold me-2">Bir daha</span>}<Rich text={drill.prompt} /></p>

      {(drill.text || drill.audio) && (
        <div className="card-soft px-4 py-5 text-center mb-4">
          {drill.text && (drill.textArabic
            ? <Ar word={drill.text.length < 22} className={`block ${drill.text.length < 14 ? "text-5xl" : drill.text.length < 40 ? "text-3xl" : "text-2xl"}`}>{drill.text}</Ar>
            : <span className="block text-2xl font-semibold"><Rich text={drill.text} /></span>)}
          {drill.audio && <div className={drill.text ? "mt-3" : ""}><Listen urls={drill.audio} big={!drill.text} /></div>}
        </div>
      )}

      <div className={`grid gap-2.5 ${drill.optionsArabic ? "grid-cols-2" : "sm:grid-cols-2"}`}>
        {drill.options.map(option => (
          <button key={option} type="button" disabled={picked !== null} onClick={() => choose(option)}
            className={`option ${drill.optionsArabic ? "option-ar ar ar-word" : ""}`} lang={drill.optionsArabic ? "ar" : undefined}
            data-state={picked === null ? undefined : option === drill.answer ? "right" : option === picked ? "wrong" : "dim"}>
            {drill.optionsArabic ? option : <Rich text={option} />}
          </button>
        ))}
      </div>

      {picked === null ? (
        allowSkip && <button type="button" onClick={() => choose("")} className="btn btn-plain w-full mt-2">Bilmiyorum, cevabı göster</button>
      ) : (
        <div ref={feedback} className="above-nav mt-4">
          <div role="status" className={`rounded-2xl border p-4 ${correct ? "bg-[#EEF6F1] border-leaf/40" : "bg-[#FCF1EE] border-brick/40"}`}>
            <div className={`font-bold flex items-center gap-2 ${correct ? "text-leaf-dark" : "text-brick-dark"}`}>
              <Icon name={correct ? "onayDaire" : "carpi"} />
              {correct ? "Doğru" : <span>Doğrusu: {drill.optionsArabic ? <Ar word className="text-2xl align-middle">{drill.answer}</Ar> : <Rich text={drill.answer} />}</span>}
            </div>
            {(drill.explain || drill.explainArabic) && (
              <div className="text-sm text-soft leading-relaxed mt-1.5 flex items-start gap-3">
                {drill.explain && <p className="flex-1 min-w-0"><Rich text={drill.explain} /></p>}
                {drill.explainArabic && drill.explainArabic !== drill.text && <Ar word className="text-2xl shrink-0 !leading-[1.5]">{drill.explainArabic}</Ar>}
              </div>
            )}
            <button ref={nextButton} type="button" onClick={next} className="btn btn-primary btn-big w-full mt-3">
              {index + 1 >= queue.length ? "Bitir" : "Sonraki"} <Icon name="ileri" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
