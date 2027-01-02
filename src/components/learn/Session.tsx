"use client";
// Bir oturum: art arda dersler (anlatım + alıştırma) ve yalnız alıştırmadan oluşan bölümler.
import { useMemo, useState } from "react";
import { coachAfterSession, stepDrills, type Drill, type Step } from "@/lib/tutor";
import { DrillRunner, type DrillResult } from "@/components/learn/Drills";
import { Coach, LessonIntro } from "@/components/learn/Lessons";
import { Rich } from "@/components/ui";
import Icon from "@/components/Icon";

export type Unit =
  | { kind: "step"; step: Step; isReview?: boolean }
  | { kind: "drills"; title: string; drills: Drill[] };

/** Bir dersin tamamlanmış sayılması için gereken doğru oranı */
export const PASS = 0.6;

export function Session({ units, onAnswer, onStepDone, onFinish, onExit }: {
  units: Unit[];
  onAnswer: (drill: Drill, correct: boolean, step?: Step) => void;
  onStepDone: (step: Step, score: number, isReview: boolean) => void;
  /** Bütün bölümler bitince bir kez çağrılır */
  onFinish: () => void;
  onExit: () => void;
}) {
  const [at, setAt] = useState(0);
  const [phase, setPhase] = useState<"intro" | "drills" | "result" | "end">(units[0]?.kind === "step" ? "intro" : "drills");
  const [result, setResult] = useState<DrillResult | null>(null);
  const [totals, setTotals] = useState<{ correct: number; total: number; wrong: string[] }>({ correct: 0, total: 0, wrong: [] });
  const [round, setRound] = useState(0);
  const unit = units[at];

  const drills = useMemo(() => {
    if (!unit) return [];
    return unit.kind === "drills" ? unit.drills : stepDrills(unit.step);
  // "round" değişince aynı dersin soruları yeniden üretilir
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [unit, round]);

  if (!unit) return null;

  const done = (r: DrillResult) => {
    const score = r.total ? r.correct / r.total : 1;
    if (unit.kind === "step" && score >= PASS) onStepDone(unit.step, score, !!unit.isReview);
    setTotals(t => ({ correct: t.correct + r.correct, total: t.total + r.total, wrong: [...t.wrong, ...r.wrong.map(d => d.mistakeLabel)] }));
    setResult(r);
    setPhase("result");
    window.scrollTo({ top: 0 });
  };
  const nextUnit = () => {
    window.scrollTo({ top: 0 });
    if (at + 1 >= units.length) { onFinish(); setPhase("end"); return; }
    setAt(at + 1);
    setResult(null);
    setPhase(units[at + 1].kind === "step" ? "intro" : "drills");
  };
  const repeat = () => { window.scrollTo({ top: 0 }); setRound(n => n + 1); setResult(null); setPhase("intro"); };

  if (phase === "end") {
    const score = totals.total ? totals.correct / totals.total : 1;
    return (
      <div className="card p-6 sm:p-8">
        <div className="text-center text-5xl text-gold mb-2"><Icon name={score >= 0.9 ? "yildiz8" : score >= 0.7 ? "hilal" : "filiz"} /></div>
        <h2 className="text-3xl font-bold text-center">Ders bitti</h2>
        <p className="text-muted text-center mb-5">{totals.correct}/{totals.total} doğru</p>
        <Coach><Rich text={coachAfterSession(score, totals.wrong)} /></Coach>
        <button type="button" onClick={onExit} className="btn btn-primary btn-big w-full mt-6">Ana ekrana dön</button>
      </div>
    );
  }

  const passed = !result || result.total === 0 || result.correct / result.total >= PASS;
  return (
    <div className="card p-4 sm:p-7">
      <div className="flex items-start justify-between gap-3 mb-4">
        <div className="min-w-0">
          {(units.length > 1 || (unit.kind === "step" && unit.isReview)) && (
            <div className="text-muted text-sm">{units.length > 1 && `Bölüm ${at + 1}/${units.length}`}{unit.kind === "step" && unit.isReview && " · tekrar"}</div>
          )}
          <h2 className="text-2xl font-bold leading-tight">{unit.kind === "step" ? unit.step.title : unit.title}</h2>
        </div>
        <button type="button" onClick={onExit} className="chip shrink-0">Ara ver</button>
      </div>
      {phase === "intro" && unit.kind === "step" && <LessonIntro step={unit.step} onStart={() => { window.scrollTo({ top: 0 }); setPhase("drills"); }} />}
      {phase === "drills" && (
        <DrillRunner key={`${at}:${round}`} drills={drills} onFinish={done}
          onAnswer={(drill, correct) => onAnswer(drill, correct, unit.kind === "step" ? unit.step : undefined)} />
      )}
      {phase === "result" && result && (
        <div className="text-center py-4">
          <div className={`text-5xl mb-2 ${passed ? "text-leaf" : "text-gold"}`}><Icon name={passed ? "onayDaire" : "tekrarOk"} /></div>
          <div className="text-xl font-bold">{result.correct}/{result.total} doğru</div>
          <p className="text-muted mt-1 mb-5 max-w-md mx-auto">
            {unit.kind === "drills" ? "Bu bölüm bitti."
              : passed ? "Ders tamamlandı ve tekrar takvimine eklendi."
              : "Ders henüz tamamlanmadı. Anlatıma bir kez daha bakıp yeniden deneyebilirsin; yanlışların eksik listende."}
          </p>
          <div className="grid gap-2 max-w-md mx-auto">
            {!passed && unit.kind === "step" && <button type="button" onClick={repeat} className="btn btn-primary btn-big">Dersi tekrarla</button>}
            <button type="button" onClick={nextUnit} className={`btn btn-big ${passed || unit.kind === "drills" ? "btn-primary" : "btn-soft"}`}>{at + 1 >= units.length ? "Bitir" : "Sonraki bölüm"}</button>
          </div>
        </div>
      )}
    </div>
  );
}
