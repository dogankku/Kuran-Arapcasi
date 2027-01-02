"use client";
// Seviye testi: okuma soruları ve kademelerden seçilmiş kelimeler.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { applyPlacement, emptyTutor, lessonById, lessonLabel, recordMistake } from "@/lib/tutor";
import { placementDrills, type Drill } from "@/lib/drills";
import type { Learner } from "@/components/app/useLearner";
import { DrillRunner } from "@/components/learn/Drills";
import { Coach } from "@/components/learn/Lessons";

export function Placement({ learner, onDone }: { learner: Learner; onDone: () => void }) {
  const { setTutor, answerWord } = learner;
  const drills = useMemo(() => placementDrills(), []);
  const questions = useMemo(() => [...drills.reading, ...drills.words], [drills]);
  const [phase, setPhase] = useState<"intro" | "test" | "result">("intro");
  const [result, setResult] = useState<{ start: string | null; repeat: string[]; words: number }>({ start: null, repeat: [], words: 0 });
  const wrong = useRef(new Map<string, Drill>());
  const known = useRef(0);
  useEffect(() => {
    if (phase !== "test") return;
    document.documentElement.dataset.ders = "";
    return () => { delete document.documentElement.dataset.ders; };
  }, [phase]);

  const answer = useCallback((drill: Drill, correct: boolean) => {
    if (drill.wordId) {
      if (correct) { known.current += 1; answerWord(drill.wordId, "known"); }
    } else if (!correct) wrong.current.set(drill.mistakeKey.replace("lesson:", ""), drill);
  }, [answerWord]);

  const finish = useCallback(() => {
    const lessons = [...wrong.current.keys()];
    setTutor(t => {
      const placed = applyPlacement(t, lessons).state;
      return [...wrong.current.values()].reduce((state, d) => recordMistake(state, d.mistakeKey, d.mistakeLabel), placed);
    });
    const outcome = applyPlacement(emptyTutor(), lessons);
    setResult({ start: outcome.start, repeat: outcome.repeat, words: known.current });
    setPhase("result");
    window.scrollTo({ top: 0 });
  }, [setTutor]);

  if (phase === "intro") {
    return (
      <div className="session card p-4 sm:p-7">
        <h2 className="text-2xl font-bold mb-4">Seviye testi</h2>
        <Coach>
          Önce {drills.reading.length} okuma sorusu, ardından {drills.words.length} kelime soracağım. Tahmin etme; bilmiyorsan “Bilmiyorum” de. Tek bir yanlış seni başa döndürmez.
        </Coach>
        <div className="grid gap-2 mt-6">
          <button type="button" onClick={() => setPhase("test")} className="btn btn-primary btn-big">Teste başla</button>
          <button type="button" onClick={onDone} className="btn btn-plain">Vazgeç</button>
        </div>
      </div>
    );
  }
  if (phase === "result") {
    const title = (id: string) => lessonById[id]?.title ?? lessonLabel(id);
    const fromStart = result.start === "H1";
    return (
      <div className="session card p-4 sm:p-7">
        <h2 className="text-2xl font-bold mb-4">Nereden başlıyoruz?</h2>
        <Coach>
          {fromStart ? "Harflerden başlıyoruz; acele yok, her gün birkaç harf yeter."
            : result.repeat.length ? `Okuman genel olarak iyi. Önce şunları tazeleyeceğiz: ${result.repeat.map(title).join(", ")}. Sonra “${title(result.start ?? "P1")}” ile devam.`
            : `“${title(result.start ?? "P1")}” dersinden başlıyoruz; öncesini biliyorsun.`}
          {" "}Sorduğum {drills.words.length} kelimeden {result.words} tanesini bildin.
        </Coach>
        <button type="button" onClick={onDone} className="btn btn-primary btn-big w-full mt-6">Planımı göster</button>
      </div>
    );
  }
  return (
    <div className="session">
      <DrillRunner drills={questions} title="Seviye testi" allowSkip={false} teach={false} onLeave={onDone} onAnswer={answer} onFinish={finish} />
    </div>
  );
}
