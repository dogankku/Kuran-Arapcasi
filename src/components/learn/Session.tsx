"use client";
// Bir ders: hocanın planındaki bölümler art arda. Ekranda yalnız ders kalır; "ara ver" denirse aynı gün kaldığı bölümden sürer.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Word } from "@/data/types";
import type { AnswerInfo, Learner } from "@/components/app/useLearner";
import { dueWords, isDue, isStudied, studiedIds, wordById } from "@/lib/learning";
import { addDays, dayOf } from "@/lib/day";
import { anchorDrills, contrastDrills, drillsForMistakes, reviewDrills, skillDrills, stepDrills, type Drill } from "@/lib/drills";
import { baseMinutes, planLabel, skillWeights, totalMinutes, type PlanItem } from "@/lib/plan";
import { afterSession } from "@/lib/coach";
import { addConfusion, walkPath } from "@/lib/habits";
import { recordMistake, type Step } from "@/lib/tutor";
import { clearUnfinished, saveUnfinished, type Totals, type Unfinished } from "@/lib/resume";
import { DrillRunner, type DrillResult } from "@/components/learn/Drills";
import { Coach, LessonIntro, type ReciteResult } from "@/components/learn/Lessons";
import { Contrast } from "@/components/learn/Remedy";
import { AnchorRepair } from "@/components/learn/AnchorRepair";
import { PassageView } from "@/components/learn/Passage";
import { PathWalk } from "@/components/learn/PathWalk";
import { Story } from "@/components/learn/Story";
import { LeaveButton, Rich, useStudyScreen } from "@/components/ui";
import Icon from "@/components/Icon";

/** Bir dersin tamamlanmış sayılması için gereken doğru oranı */
export const PASS = 0.6;

type Phase = "intro" | "drills" | "story" | "result" | "end";
/** Anlatımla açılan bölümler; tekrar günü gelen ders soruyla açılır: önce hatırlamaya çalışmak öğretir, takılan anlatıma döner. */
const openingPhase = (item: PlanItem): Phase => (item.type === "step" ? (item.isReview ? "drills" : "intro") : ["contrast", "passage", "anchors", "path"].includes(item.type) ? "intro" : "drills");
const wordsOf = (ids: number[]): Word[] => ids.map(id => wordById.get(id)).filter((w): w is Word => !!w);

function makeDrills(item: PlanItem, { tutor, progress, profile }: Learner): Drill[] {
  const weights = skillWeights(profile);
  switch (item.type) {
    case "step": return stepDrills(item.step, item.wordIds, weights);
    // Ara verilip dönüldüyse bugün cevaplanmış kelimeler bir daha sorulmaz
    case "words-review": return reviewDrills(wordsOf(item.wordIds.filter(id => isDue(progress[id]))), progress, weights, item.gentle);
    case "anchors": return anchorDrills(wordsOf(item.wordIds));
    case "mistakes": return drillsForMistakes(item.keys);
    case "contrast": return contrastDrills(item.pairs);
    case "skill": return skillDrills(item.skill, tutor, progress);
    case "path": case "passage": return [];
  }
}

/** Ekran başında geçen süre, dakika: dokunuşlar arasındaki uzun boşluklar sayılmaz. */
function useActiveMinutes(initial: number) {
  const minutes = useRef(initial);
  useEffect(() => {
    let last = Date.now();
    const tick = () => { const now = Date.now(); minutes.current += Math.min(now - last, 90_000) / 60_000; last = now; };
    const events = ["pointerdown", "keydown", "scroll"] as const;
    events.forEach(name => window.addEventListener(name, tick, { passive: true, capture: true }));
    return () => events.forEach(name => window.removeEventListener(name, tick, { capture: true }));
  }, []);
  return minutes;
}

export function Session({ items, learner, resume, daily = false, onExit }: {
  items: PlanItem[];
  learner: Learner;
  /** Yarım kalan ders sürdürülüyorsa kaydı */
  resume?: Unfinished;
  /** Günün dersi mi? Yalnız o, yarım kalınca saklanır ve "bugünkü ders" sayılır. */
  daily?: boolean;
  onExit: () => void;
}) {
  const [at, setAt] = useState(resume?.at ?? 0);
  const [phase, setPhase] = useState<Phase>(() => openingPhase(items[resume?.at ?? 0]));
  const [result, setResult] = useState<DrillResult | null>(null);
  const [totals, setTotals] = useState<Totals>(resume?.totals ?? { correct: 0, total: 0, wrong: [] });
  const [round, setRound] = useState(0);
  const [extra, setExtra] = useState<Drill[] | null>(null);
  const startedAt = useRef(resume?.startedAt ?? Date.now());
  const planned = useRef(resume?.planned ?? totalMinutes(items));
  const base = useRef(resume?.base ?? baseMinutes(items));
  const minutes = useActiveMinutes(resume?.minutes ?? 0);
  const latest = useRef(learner);
  latest.current = learner;

  const item = items[at];
  // "round" değişince aynı bölümün soruları yeniden üretilir
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const drills = useMemo(() => makeDrills(item, latest.current), [item, round]);
  // Çapa yöntemi yalnız ilk kelime dersinde anlatılır
  const [firstWords] = useState(() => studiedIds(learner.progress).length === 0);
  const weak = useMemo(() => new Set(learner.profile.skills.filter(s => s.level === "zayif").map(s => s.skill)), [learner.profile]);
  const canTrim = useCallback((d: Drill) => !weak.has(d.skill), [weak]);

  useStudyScreen();

  // Yarım kalma kaydı: her bölümde ve sayfa arka plana geçince yenilenir
  const persist = useCallback(() => {
    if (!daily || phase === "end") return;
    saveUnfinished({
      day: dayOf(), items, at: phase === "result" || phase === "story" ? Math.min(at + 1, items.length - 1) : at, startedAt: startedAt.current,
      minutes: Math.round(minutes.current * 10) / 10, planned: planned.current, base: base.current, totals,
    });
  }, [daily, phase, items, at, totals, minutes]);
  useEffect(() => {
    persist();
    window.addEventListener("pagehide", persist);
    document.addEventListener("visibilitychange", persist);
    return () => { window.removeEventListener("pagehide", persist); document.removeEventListener("visibilitychange", persist); };
  }, [persist]);

  const top = () => window.scrollTo({ top: 0 });
  const log = () => learner.sessionEnd({ startedAt: startedAt.current, minutes: minutes.current, planned: planned.current, base: base.current, finished: true }, daily);
  const finish = () => {
    if (daily) clearUnfinished();
    log();
    setPhase("end");
    top();
  };
  const nextItem = () => {
    if (at + 1 >= items.length) { finish(); return; }
    setAt(at + 1);
    setResult(null);
    setPhase(openingPhase(items[at + 1]));
    top();
  };
  const leave = () => {
    if ((phase === "result" || phase === "story") && lastItem) { finish(); return; }
    persist();
    if (!daily && minutes.current >= 1) log();
    onExit();
  };

  // Sorusu kalmamış bölüm (ör. tekrarı başka yerde yapılmış kelimeler) kendiliğinden geçilir
  useEffect(() => {
    if (phase === "drills" && !drills.length) nextItem();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, drills]);

  const answer = (drill: Drill, correct: boolean, info: AnswerInfo) => learner.answerDrill(drill, correct, info, item.type === "step" ? item.step : undefined);
  const lastItem = at + 1 >= items.length;

  const done = (r: DrillResult) => {
    const score = r.total ? r.correct / r.total : 1;
    const passed = score >= PASS;
    // Bölünmüş kelime dersi, son parçası da çalışılınca tamamlanır
    const whole = item.type === "step" && passed && (item.step.kind !== "words" || item.step.wordIds!.every(id => isStudied(latest.current.progress[id])));
    if (whole) learner.stepDone(item.step, score, !!item.isReview);
    if (item.type === "anchors") learner.setHabits(h => ({ ...h, refreshed: { ...h.refreshed, ...Object.fromEntries(item.wordIds.map(id => [id, dayOf()])) } }));
    setTotals(t => ({ correct: t.correct + r.correct, total: t.total + r.total, wrong: [...t.wrong, ...r.wrong.map(d => ({ key: d.mistakeKey, label: d.mistakeLabel }))] }));
    setResult(r);
    // Biten kelime dersi hikâyesiyle kapanır: kelimeler ilk kez cümle içinde, yan yana okunur
    if (whole && item.step.kind === "words" && !item.isReview) { setPhase("story"); top(); }
    else if (lastItem && (passed || item.type !== "step")) finish();
    else { setPhase("result"); top(); }
  };

  // Sesli okumanın sonucu da hocanın defterine geçer: yanlış ayet ve karışan harf, sonraki derslerde çalışılır
  const onRecite: ReciteResult = (surah, title, { read, wrong, letters, rules }) => {
    for (const ayah of read) learner.answerSkill("okuma", !wrong.includes(ayah));
    learner.setTutor(t => {
      const verses = wrong.reduce((state, ayah) => recordMistake(state, `ayah:${surah}:${ayah}`, `${title} ${ayah}. ayet`), t);
      return rules.reduce((state, rule) => recordMistake(state, `rule:${rule}`, `Kural: ${rule}`), verses);
    });
    for (const [a, b] of letters) learner.setHabits(h => addConfusion(h, { kind: "harf", a, b }));
  };

  if (phase === "end") {
    if (extra) {
      return (
        <div className="session">
          <DrillRunner drills={extra} title="Yanlışların" onLeave={() => setExtra(null)} onAnswer={(d, ok, info) => learner.answerDrill(d, ok, info)}
            onFinish={r => { setTotals(t => ({ ...t, wrong: r.wrong.map(d => ({ key: d.mistakeKey, label: d.mistakeLabel })) })); setExtra(null); top(); }} />
        </div>
      );
    }
    const score = totals.total ? totals.correct / totals.total : 1;
    const wrong = [...new Map(totals.wrong.map(w => [w.key, w.label])).entries()];
    const repeatable = drillsForMistakes(wrong.map(([key]) => key), 12);
    return (
      <div className="session card p-5 sm:p-8">
        <div className="text-center text-5xl text-gold mb-2"><Icon name={score >= 0.9 ? "yildiz8" : score >= 0.7 ? "hilal" : "filiz"} /></div>
        <h2 className="text-3xl font-bold text-center">{daily ? "Bugünkü ders bitti" : "Çalışma bitti"}</h2>
        {totals.total > 0 && <p className="text-muted text-center mb-4">{totals.correct}/{totals.total} doğru{learner.streak.currentStreak > 1 && ` · ${learner.streak.currentStreak} gündür her gün`}</p>}
        <Coach><Rich text={afterSession({ score, wrongLabels: wrong.map(([, label]) => label), minutes: minutes.current, tomorrow: dueWords(learner.progress, addDays(dayOf(), 1)).length })} /></Coach>
        {repeatable.length > 0 && (
          <button type="button" onClick={() => { setExtra(repeatable); top(); }} className="btn btn-outline btn-big w-full mt-5">Yanlışlarımı şimdi tekrar et</button>
        )}
        <button type="button" onClick={onExit} className={`btn btn-primary btn-big w-full ${repeatable.length ? "mt-2" : "mt-5"}`}>Ana ekrana dön</button>
      </div>
    );
  }

  const label = planLabel(item);
  if (phase === "drills") {
    return (
      <div className="session">
        <DrillRunner key={`${at}:${round}`} drills={drills} title={label} onFinish={done} onAnswer={answer} onLeave={leave} canTrim={item.type === "words-review" ? undefined : canTrim} />
      </div>
    );
  }

  const passed = !result || result.total === 0 || result.correct / result.total >= PASS;
  const following = items[at + 1];
  return (
    <div className="session">
      <div className="flex items-center gap-2 mb-3">
        <LeaveButton onClick={leave} />
        <div className="flex-1 flex gap-1" role="img" aria-label={`Bölüm ${at + 1}/${items.length}`}>
          {items.map((_, i) => <span key={i} className={`h-1.5 flex-1 rounded-full ${i < at || (i === at && phase !== "intro") ? "bg-leaf" : i === at ? "bg-gold" : "bg-track"}`} />)}
        </div>
      </div>
      {phase === "intro" && (
        <>
          <h2 className="text-2xl font-bold leading-tight mb-1"><Rich text={label} /></h2>
          {item.why && item.type !== "anchors" && item.type !== "path" && <p className="text-muted mb-3 leading-snug"><Rich text={item.why} /></p>}
          <div className="mt-3">
            {item.type === "step" && <LessonIntro step={item.step} wordIds={item.wordIds} explain={firstWords} onRecite={onRecite} onStart={() => { top(); setPhase("drills"); }} />}
            {item.type === "anchors" && <AnchorRepair words={wordsOf(item.wordIds)} progress={learner.progress} onStart={() => { top(); setPhase("drills"); }} />}
            {item.type === "path" && (
              <PathWalk surah={item.surah} recall={item.recall} onFinish={(slips, stations) => {
                learner.setHabits(h => walkPath(h, item.surah, slips, stations));
                learner.answerSkill("ayet", slips.length <= stations / 3);
                nextItem();
              }} />
            )}
            {item.type === "contrast" && (
              <>
                <div className="grid gap-5">{item.pairs.map(pair => <Contrast key={`${pair.a}|${pair.b}`} pair={pair} />)}</div>
                <div className="sticky-foot mt-5"><button type="button" onClick={() => { top(); setPhase("drills"); }} className="btn btn-primary btn-big w-full shadow-lg">Farkını gördüm, sor <Icon name="ileri" /></button></div>
              </>
            )}
            {item.type === "passage" && (
              <PassageView surah={item.surah} ayah={item.ayah} onRate={(rate, ms) => {
                learner.setHabits(h => ({ ...h, passages: { ...h.passages, [`${item.surah}:${item.ayah}`]: rate } }));
                if (rate !== 1) learner.answerSkill("ayet", rate === 2, ms);
                nextItem();
              }} />
            )}
          </div>
        </>
      )}
      {phase === "story" && item.type === "step" && (
        <>
          <h2 className="text-2xl font-bold leading-tight mb-1">Dersin hikâyesi</h2>
          <Story lesson={Number(item.step.id.slice(2))} onDone={() => { if (lastItem) finish(); else { setPhase("result"); top(); } }} />
        </>
      )}
      {phase === "result" && result && (
        <div className="text-center py-6">
          <div className={`text-5xl mb-2 ${passed ? "text-leaf" : "text-gold"}`}><Icon name={passed ? "onayDaire" : "tekrarOk"} /></div>
          <div className="text-2xl font-bold">{result.correct}/{result.total} doğru</div>
          <p className="text-muted mt-1 mb-6 max-w-md mx-auto leading-relaxed">
            {item.type !== "step" ? (passed ? "Bu bölüm bitti." : "Takıldıkların aklımda; yarın yeniden önüne getireceğim.")
              : passed ? (item.isReview ? "Hâlâ aklında. Bir dahaki tekrarı daha ileri bir güne koydum." : "Ders tamamlandı ve tekrar takvimine eklendi.")
              : "Ders henüz oturmadı. Anlatıma bir kez daha bakıp yeniden deneyelim; yanlışların eksik listende."}
          </p>
          <div className="grid gap-2 max-w-md mx-auto">
            {!passed && item.type === "step" && <button type="button" onClick={() => { top(); setRound(n => n + 1); setResult(null); setPhase("intro"); }} className="btn btn-primary btn-big">Dersi tekrarla</button>}
            <button type="button" onClick={nextItem} className={`btn btn-big ${passed || item.type !== "step" ? "btn-primary" : "btn-soft"}`}>
              {following ? <span>Sıradaki: <Rich text={planLabel(following)} /></span> : "Bitir"}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

/** Yol haritasından ya da listeden seçilen tek ders */
export const singleStep = (step: Step): PlanItem[] => [{ type: "step", step, minutes: step.minutes }];
