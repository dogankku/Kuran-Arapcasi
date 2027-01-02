"use client";
// Bugün: anlama oranı, hocanın günlük planı, eksikler ve yol haritası.
import { useEffect, useMemo, useState } from "react";
import {
  PATH, buildDailyPlan, coachGreeting, drillsForMistakes, isDone, lessonById, nextSteps, planMinutes, reviewDrills, studiedMistakes, studiedToday,
  trackProgress, understandingUnlocked, UNDERSTANDING_UNLOCK, type Minutes, type PlanItem, type Step, type Track,
} from "@/lib/tutor";
import { coverageOf, knownIds, nextGoal, percent, studiedIds, wordById } from "@/lib/learning";
import { readPlace } from "@/lib/quranPlace";
import type { Learner } from "@/components/app/useLearner";
import { Session, type Unit } from "@/components/learn/Session";
import { Placement } from "@/components/learn/Placement";
import { Coach } from "@/components/learn/Lessons";
import { InstallTip } from "@/components/app/InstallTip";
import { Ar, Bar, Rich, Ring } from "@/components/ui";
import Icon, { type IconName } from "@/components/Icon";
import type { Word } from "@/data/types";

const planLabel = (item: PlanItem): string =>
  item.type === "step" ? `${item.isReview ? "Tekrar: " : ""}${item.step.title}`
  : item.type === "words-review" ? `Kelime tekrarı: ${item.wordIds.length} kelime` : "Zorlandığın konular";
const planIcon = (item: PlanItem): IconName =>
  item.type === "words-review" ? "tekrarOk" : item.type === "mistakes" ? "filiz" : item.step.track === "okuma" ? "ses" : item.step.kind === "words" ? "liste" : item.step.kind === "grammar" ? "kalem" : "ayet";

function toUnits(plan: PlanItem[]): Unit[] {
  return plan.map((item): Unit => {
    if (item.type === "step") return { kind: "step", step: item.step, isReview: item.isReview };
    if (item.type === "mistakes") return { kind: "drills", title: "Zorlandığın konular", drills: drillsForMistakes(item.keys) };
    return { kind: "drills", title: "Kelime tekrarı", drills: reviewDrills(item.wordIds.map(id => wordById.get(id)).filter((w): w is Word => !!w)) };
  }).filter(unit => unit.kind === "step" || unit.drills.length > 0);
}

export function TodaySection({ learner }: { learner: Learner }) {
  const { tutor, progress, name, today, setTutor, answerDrill, answerWord, stepDone, sessionDone } = learner;
  const [view, setView] = useState<"home" | "placement" | "session">("home");
  const [units, setUnits] = useState<Unit[]>([]);

  const plan = useMemo(() => buildDailyPlan(tutor, progress, today || undefined), [tutor, progress, today]);
  const mistakes = useMemo(() => studiedMistakes(tutor), [tutor]);
  const greeting = useMemo(() => coachGreeting(name, tutor, progress), [name, tutor, progress]);
  const finishedToday = studiedToday(tutor, today || undefined);

  const start = (next: Unit[]) => { if (next.length) { setUnits(next); setView("session"); window.scrollTo({ top: 0 }); } };
  const home = () => { setView("home"); window.scrollTo({ top: 0 }); };

  if (view === "placement") {
    return <Placement tutor={tutor} setTutor={setTutor} onWordKnown={id => answerWord(id, "known")} onDone={home} />;
  }
  if (view === "session") {
    return <Session units={units} onAnswer={answerDrill} onStepDone={stepDone} onFinish={sessionDone} onExit={home} />;
  }

  const minutes = plan.reduce((sum, item) => sum + planMinutes(item), 0);
  return (
    <div className="grid gap-4">
      <Overview learner={learner} />

      <section className="card p-4 sm:p-6">
        <Coach><Rich text={greeting} /></Coach>
        {!tutor.placementDone ? (
          <div className="grid gap-2 mt-5">
            <button type="button" onClick={() => setView("placement")} className="btn btn-primary btn-big">Seviye testine başla</button>
            <button type="button" onClick={() => setTutor(t => ({ ...t, placementDone: true }))} className="btn btn-plain">Arap harflerini bilmiyorum, en baştan başla</button>
          </div>
        ) : plan.length === 0 ? (
          <p className="mt-5 text-muted">Bütün yolu tamamladın. Bundan sonrası tekrar ve bol bol Kur&apos;an okumak.</p>
        ) : (
          <div className="mt-5">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
              <h2 className="text-2xl font-bold">{finishedToday ? "Devam etmek istersen" : "Bugünün dersi"}</h2>
              <div className="flex gap-1.5" role="group" aria-label="Günlük süre">
                {([10, 25, 60] as Minutes[]).map(m => (
                  <button key={m} type="button" aria-pressed={tutor.minutes === m} onClick={() => setTutor(t => ({ ...t, minutes: m }))} className={`chip ${tutor.minutes === m ? "chip-on" : ""}`}>{m} dk</button>
                ))}
              </div>
            </div>
            {finishedToday && <p className="text-leaf font-medium mb-2"><Icon name="onayDaire" /> Bugünkü dersini yaptın. Yarın kaldığın yerden sürer.</p>}
            <ol className="mb-4">
              {plan.map((item, i) => (
                <li key={i} className="flex items-center gap-3 py-2 border-b border-line/60 last:border-0">
                  <span className="text-xl text-leaf"><Icon name={planIcon(item)} /></span>
                  <span className="flex-1 min-w-0">{planLabel(item)}</span>
                  <span className="text-muted text-sm whitespace-nowrap">{planMinutes(item)} dk</span>
                </li>
              ))}
            </ol>
            <button type="button" onClick={() => start(toUnits(plan))} className={`btn btn-big w-full ${finishedToday ? "btn-outline" : "btn-primary"}`}>
              {finishedToday ? "Yeni derse geç" : "Derse başla"} · yaklaşık {minutes} dk
            </button>
          </div>
        )}
      </section>

      <ReadLink />
      <InstallTip learner={learner} />

      {tutor.placementDone && (
        <>
          {mistakes.length > 0 && (
            <section className="card p-4 sm:p-6">
              <div className="flex items-center justify-between gap-2 mb-3">
                <h2 className="text-2xl font-bold">Zorlandıkların</h2>
                <button type="button" className="chip" onClick={() => start([{ kind: "drills", title: "Zorlandığın konular", drills: drillsForMistakes(mistakes.slice(0, 6).map(m => m.key)) }])}>Hepsini çalış</button>
              </div>
              <div className="flex flex-wrap gap-2">
                {mistakes.slice(0, 10).map(m => (
                  <button key={m.key} type="button" className="chip !whitespace-normal text-start" onClick={() => start([{ kind: "drills", title: m.label, drills: drillsForMistakes([m.key]) }])}>
                    <span><Rich text={m.label} /></span>{m.count > 1 && <span className="text-brick-dark">×{m.count}</span>}
                  </button>
                ))}
              </div>
              <p className="text-muted text-sm mt-3">Doğru yaptıkça listeden düşer.</p>
            </section>
          )}
          <Roadmap learner={learner} onStart={step => start([{ kind: "step", step }])} />
        </>
      )}
    </div>
  );
}

function Overview({ learner }: { learner: Learner }) {
  const { progress, streak } = learner;
  const known = useMemo(() => knownIds(progress), [progress]);
  const studied = useMemo(() => studiedIds(progress), [progress]);
  const share = coverageOf(known);
  const goal = nextGoal(progress);
  return (
    <section className="card p-4 sm:p-6">
      <div className="text-center">
        <Ar className="text-2xl sm:text-3xl text-leaf">أَفَلَا يَتَدَبَّرُونَ الْقُرْآنَ</Ar>
        <p className="text-muted text-sm italic">“Kur&apos;an üzerinde düşünmüyorlar mı?” Nisâ 82</p>
      </div>
      <div className="rule my-3" />
      <div className="flex items-center gap-4">
        <Ring known={share} studied={coverageOf(studied)} text={percent(share)} />
        <div className="min-w-0">
          <p className="font-semibold leading-snug">
            {known.length ? `Kur'an metnindeki kelimelerin ${percent(share)} kadarını tanıyorsun.` : "Kur'an'ın kelimelerini tek tek tanımaya başlıyoruz."}
          </p>
          <p className="text-muted text-sm mt-1">
            {studied.length > 0 && `${known.length} kelime öğrenildi${studied.length > known.length ? `, ${studied.length - known.length} kelime yolda` : ""}. `}
            {goal && `${known.length ? "Sıradaki" : "İlk"} ${goal.words} kelimeyle ${percent(goal.share)} olur.`}
          </p>
          {streak.currentStreak > 0 && <p className="text-bronze text-sm font-medium mt-1"><Icon name="kandil" /> {streak.currentStreak} gündür her gün çalışıyorsun</p>}
        </div>
      </div>
    </section>
  );
}

/** Kur'an okuma ekranında kalınan yer */
function ReadLink() {
  const [place, setPlace] = useState<ReturnType<typeof readPlace>>(null);
  useEffect(() => setPlace(readPlace()), []);
  if (!place) return null;
  return (
    <a href={place.href} className="card flex items-center gap-3 px-4 py-3 no-underline text-ink">
      <span className="text-2xl text-leaf"><Icon name="kitap" /></span>
      <span className="flex-1"><span className="block text-muted text-sm">Kur&apos;an okumada kaldığın yer</span><b>{place.name}, {place.ayah}. ayet</b></span>
      <Icon name="ileri" />
    </a>
  );
}

const TRACKS: { id: Track; title: string; text: string }[] = [
  { id: "okuma", title: "Okuma yolu", text: "harfler, harekeler, tecvid, kısa sureler" },
  { id: "anlama", title: "Anlama yolu", text: "kelimeler, gramer, ayet analizi" },
];

function Roadmap({ learner, onStart }: { learner: Learner; onStart: (step: Step) => void }) {
  const { tutor, progress } = learner;
  const [track, setTrack] = useState<Track>("okuma");
  const [all, setAll] = useState(false);
  const unlocked = understandingUnlocked(tutor);
  const steps = PATH.filter(s => s.track === track);
  const next = nextSteps(tutor, progress, track, 1)[0];
  const at = next ? steps.indexOf(next) : 0;
  const visible = all ? steps : steps.slice(Math.max(0, at - 2), at + 6);
  const locked = track === "anlama" && !unlocked;
  return (
    <section className="card p-4 sm:p-6">
      <h2 className="text-2xl font-bold mb-3">Yol haritası</h2>
      <div className="grid sm:grid-cols-2 gap-2.5 mb-4">
        {TRACKS.map(t => {
          const p = trackProgress(tutor, progress, t.id);
          return (
            <button key={t.id} type="button" aria-pressed={track === t.id} onClick={() => { setTrack(t.id); setAll(false); }}
              className={`card-soft p-3.5 text-start cursor-pointer ${track === t.id ? "!border-leaf" : ""}`}>
              <span className="flex items-center justify-between font-semibold mb-1.5"><span>{t.title}</span><span className="text-muted text-sm tabular-nums">{p.done}/{p.total}</span></span>
              <Bar value={p.pct} tone={t.id === "anlama" ? "gold" : undefined} label={t.title} />
              <span className="block text-muted text-sm mt-1.5">{t.text}</span>
            </button>
          );
        })}
      </div>
      {locked && <p className="text-muted text-sm mb-2"><Icon name="kilit" /> “{lessonById[UNDERSTANDING_UNLOCK].title}” dersini bitirince açılır: önce harekeli yazıyı okuyabilmen gerekiyor.</p>}
      <ol>
        {visible.map(step => {
          const done = isDone(tutor, step, progress);
          const current = step === next;
          return (
            <li key={step.id}>
              <button type="button" disabled={locked} onClick={() => onStart(step)}
                className={`w-full flex items-center gap-3 px-2 py-2.5 text-start rounded-xl border-b border-line/50 ${current ? "bg-mint" : ""} disabled:opacity-60`}>
                <span className={`text-lg ${done ? "text-leaf" : current ? "text-leaf" : "text-gold"}`}><Icon name={done ? "onayDaire" : current ? "play" : "ayet"} /></span>
                <span className="flex-1 min-w-0">
                  <span className={`block ${current ? "font-semibold" : ""}`}>{step.title}</span>
                  <span className="block text-muted text-sm truncate">{step.subtitle}</span>
                </span>
                {done && <span className="text-muted text-sm">Tekrar et</span>}
              </button>
            </li>
          );
        })}
      </ol>
      {visible.length < steps.length && <button type="button" onClick={() => setAll(true)} className="btn btn-plain w-full mt-2">{steps.length} dersin tamamını göster</button>}
      {all && <button type="button" onClick={() => setAll(false)} className="btn btn-plain w-full mt-2">Kısalt</button>}
    </section>
  );
}
