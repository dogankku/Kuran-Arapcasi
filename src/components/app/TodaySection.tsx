"use client";
// Bugün: hocanın karşılaması, günün dersi ve yol haritası. Ders ve seviye testi aynı bölümde, kendi adresinde açılır.
import { useEffect, useMemo, useRef, useState } from "react";
import {
  PATH, UNDERSTANDING_UNLOCK, isDone, lessonById, nextSteps, trackProgress, understandingUnlocked, type Step, type Track,
} from "@/lib/tutor";
import { buildDailyPlan, planLabel, planPictures, totalMinutes, type PlanItem } from "@/lib/plan";
import { keepOffline } from "@/lib/offline";
import { greetingOf, insightOf } from "@/lib/coach";
import { coverageOf, knownIds, nextGoal, percent, studiedIds } from "@/lib/learning";
import { GOALS } from "@/lib/habits";
import { clearUnfinished, readUnfinished, type Unfinished } from "@/lib/resume";
import { dayOf } from "@/lib/day";
import { readPlace } from "@/lib/quranPlace";
import type { Learner } from "@/components/app/useLearner";
import { go, goBack, type Route } from "@/components/app/route";
import { Session, singleStep } from "@/components/learn/Session";
import { Placement } from "@/components/learn/Placement";
import { Coach } from "@/components/learn/Lessons";
import { InstallTip } from "@/components/app/InstallTip";
import { GoalChoice, TimeChoice } from "@/components/app/StudySettings";
import { Ar, Bar, Rich, Ring, Sheet, SheetClose } from "@/components/ui";
import Icon, { type IconName } from "@/components/Icon";

type Active = { items: PlanItem[]; daily: boolean; resume?: Unfinished };

export function TodaySection({ learner, route }: { learner: Learner; route: Route }) {
  const [active, setActive] = useState<Active | null>(null);
  const inLesson = useRef(false);
  const tab = route.tab;

  // Ders kendi adresinde durur: telefonun geri tuşu uygulamadan çıkmaz, ana ekrana döner.
  useEffect(() => {
    if (tab === "ders") {
      if (active) inLesson.current = true;
      else goBack("bugun"); // sayfa yenilendi: ders, ana ekrandaki "devam et" ile sürer
    } else if (inLesson.current) {
      inLesson.current = false;
      setActive(null);
    }
  }, [tab, active]);

  const start = (next: Active) => { if (next.items.length) { setActive(next); go("bugun/ders"); } };
  if (tab === "test") {
    return <Placement learner={learner} onDone={() => goBack("bugun")} />;
  }
  if (tab === "ders" && active) {
    return <Session items={active.items} daily={active.daily} resume={active.resume} learner={learner} onExit={() => goBack("bugun")} />;
  }
  return <Home learner={learner} start={start} />;
}

// ─── Ana ekran ──────────────────────────────────────────────────────────────

const planIcon = (item: PlanItem): IconName => {
  switch (item.type) {
    case "words-review": return "tekrarOk";
    case "mistakes": return "filiz";
    case "contrast": return "ayn";
    case "anchors": return "resim";
    case "path": return "cami";
    case "skill": return "pusula";
    case "passage": return "kitap";
    case "step": return item.step.track === "okuma" ? "ses" : item.step.kind === "words" ? "liste" : item.step.kind === "grammar" ? "kalem" : "ayet";
  }
};

function Home({ learner, start }: { learner: Learner; start: (next: Active) => void }) {
  const { tutor, progress, habits, profile, anchors, name, today, streak } = learner;
  const [settings, setSettings] = useState(false);
  const [left, setLeft] = useState<Unfinished | null>(null);
  useEffect(() => { const found = readUnfinished(); setLeft(found && !found.stale ? found.lesson : null); }, []);

  const plan = useMemo(() => buildDailyPlan({ state: tutor, progress, habits, profile, anchors, today: today || undefined }), [tutor, progress, habits, profile, anchors, today]);
  const insight = useMemo(() => insightOf({ name, state: tutor, progress, habits, profile }), [name, tutor, progress, habits, profile]);
  const finished = !!tutor.lastSessionAt && dayOf(tutor.lastSessionAt) === (today || dayOf());
  useEffect(() => {
    const timer = setTimeout(() => keepOffline(planPictures(plan)), 1500);
    return () => clearTimeout(timer);
  }, [plan]);

  if (!tutor.placementDone) return <Welcome learner={learner} />;

  const begin = () => {
    if (left) { learner.sessionEnd({ ...left, finished: false }, false); clearUnfinished(); setLeft(null); }
    start({ items: plan, daily: true });
  };
  return (
    <div className="grid gap-4 max-w-3xl mx-auto">
      <section className="card p-4 sm:p-6">
        <div className="flex items-center gap-3">
          <div aria-hidden className="w-12 h-12 shrink-0 rounded-t-[1.5rem] rounded-b-lg flex items-center justify-center text-2xl bg-brand text-brand-ink"><Icon name="mihrap" /></div>
          <h2 className="flex-1 min-w-0 text-2xl font-bold leading-tight">{greetingOf(name)}</h2>
          {streak.currentStreak > 0 && (
            <span className="chip !cursor-default !px-2.5" title="Günlük seri" aria-label={`${streak.currentStreak} gündür her gün çalışıyorsun`}><Icon name="kandil" className="text-bronze" /> <b className="tabular-nums">{streak.currentStreak}</b></span>
          )}
        </div>
        <p className="leading-relaxed mt-3">
          {finished && !left ? <><b className="text-leaf"><Icon name="onayDaire" /> Bugünkü dersini yaptın.</b> Yarın kaldığımız yerden süreriz; vaktin varsa biraz daha çalışabiliriz.</> : <Rich text={insight} />}
        </p>

        {left ? (
          <div className="grid gap-2 mt-4">
            <button type="button" onClick={() => start({ items: left.items, daily: true, resume: left })} className="btn btn-primary btn-big w-full !min-h-14">Derse devam et · {left.at + 1}. bölüm</button>
            <button type="button" onClick={begin} className="btn btn-plain">Bırak, yeni ders kur</button>
          </div>
        ) : plan.length === 0 ? (
          <p className="mt-4 text-muted">Bütün yolu tamamladın. Bundan sonrası tekrar ve bol bol Kur&apos;an okumak.</p>
        ) : (
          <button type="button" onClick={begin} className={`btn btn-big w-full mt-4 !min-h-14 !text-lg ${finished ? "btn-outline" : "btn-primary"}`}>
            {finished ? "Biraz daha çalış" : "Derse başla"} · {totalMinutes(plan)} dk
          </button>
        )}

        {!left && plan.length > 0 && (
          <ol className="mt-4">
            {plan.map((item, i) => (
              <li key={i} className="flex items-start gap-3 py-2.5 border-t border-line/70">
                <span className="text-xl text-leaf pt-0.5"><Icon name={planIcon(item)} /></span>
                <span className="flex-1 min-w-0">
                  <span className="block leading-snug"><Rich text={planLabel(item)} /></span>
                  {item.why && <span className="block text-muted text-sm leading-snug mt-0.5"><Rich text={item.why} /></span>}
                </span>
                <span className="text-muted text-sm whitespace-nowrap pt-0.5">{item.minutes} dk</span>
              </li>
            ))}
          </ol>
        )}
        <button type="button" onClick={() => setSettings(true)} className="btn btn-plain w-full mt-1">
          {habits.goal ? "Amacı ya da süreyi değiştir" : "Amacını ve süreni seç, dersi ona göre kurayım"}
        </button>
      </section>

      <Overview learner={learner} />
      <ReadLink />
      <InstallTip learner={learner} />
      <Roadmap learner={learner} onStart={step => start({ items: singleStep(step), daily: false })} />
      <p className="text-center py-3"><Ar className="block text-2xl text-leaf">أَفَلَا يَتَدَبَّرُونَ الْقُرْآنَ</Ar><span className="text-muted text-sm">“Kur&apos;an üzerinde düşünmüyorlar mı?” Nisâ 82</span></p>

      <Sheet open={settings} onClose={() => setSettings(false)} label="Amaç ve süre">
        <div className="p-4 sm:p-5">
          <div className="flex items-center justify-between mb-3"><h2 className="text-2xl font-bold">Amacın</h2><SheetClose onClose={() => setSettings(false)} /></div>
          <GoalChoice learner={learner} />
          <h2 className="text-2xl font-bold mt-5 mb-3">Günlük süre</h2>
          <TimeChoice learner={learner} />
          <button type="button" onClick={() => setSettings(false)} className="btn btn-primary btn-big w-full mt-5">Tamam</button>
        </div>
      </Sheet>
    </div>
  );
}

// ─── İlk açılış ─────────────────────────────────────────────────────────────

function Welcome({ learner }: { learner: Learner }) {
  const [step, setStep] = useState<0 | 1>(0);
  const goal = GOALS.find(g => g.id === learner.habits.goal);
  const answers: { title: string; text: string; onPick: () => void }[] = [
    { title: "Hayır", text: "Harflerden başlıyoruz; acele yok", onPick: () => learner.setTutor(t => ({ ...t, placementDone: true })) },
    { title: "Biraz", text: "Kısa bir testle nereden başlayacağımızı buluruz", onPick: () => go("bugun/test") },
    { title: "Evet, okuyorum", text: "Testle bildiklerini atlayıp eksiklerine bakarız", onPick: () => go("bugun/test") },
  ];
  return (
    <section className="card p-4 sm:p-6 max-w-2xl mx-auto">
      {step === 0 ? (
        <>
          <Coach><b>Esselâmü aleyküm.</b> Dersi sana göre kuracağım. Önce söyle: ne istiyorsun?</Coach>
          <div className="mt-4"><GoalChoice learner={learner} onPick={() => setStep(1)} /></div>
        </>
      ) : (
        <>
          <Coach>{goal && <><b>{goal.title}</b>: güzel. </>}Arapça harfleri okuyabiliyor musun?</Coach>
          <div className="grid gap-2 mt-4">
            {answers.map(a => (
              <button key={a.title} type="button" onClick={a.onPick} className="card-soft px-4 py-3 text-start cursor-pointer">
                <span className="block font-semibold text-lg leading-snug">{a.title}</span><span className="block text-muted leading-snug">{a.text}</span>
              </button>
            ))}
          </div>
          <button type="button" onClick={() => setStep(0)} className="btn btn-plain mt-2"><Icon name="geri" /> Geri</button>
        </>
      )}
    </section>
  );
}

// ─── Özet, okuma yeri, yol haritası ─────────────────────────────────────────

function Overview({ learner }: { learner: Learner }) {
  const { progress } = learner;
  const known = useMemo(() => knownIds(progress), [progress]);
  const studied = useMemo(() => studiedIds(progress), [progress]);
  const share = coverageOf(known);
  const goal = nextGoal(progress);
  return (
    <a href="#ilerleme" className="card flex items-center gap-4 p-4 no-underline text-ink">
      <Ring known={share} studied={coverageOf(studied)} text={percent(share)} size={80} />
      <span className="flex-1 min-w-0">
        <span className="block font-semibold leading-snug">{known.length ? `Kur'an'daki kelimelerin ${percent(share)} kadarını tanıyorsun` : "Kur'an'ın kelimelerini tek tek tanımaya başlıyoruz"}</span>
        <span className="block text-muted text-sm mt-1 leading-snug">
          {studied.length > 0 ? `${known.length} kelime öğrenildi, ${studied.length - known.length} kelime yolda. ` : goal ? `İlk ${goal.words} kelime bunu ${percent(goal.share)} yapar. ` : ""}
          <span className="text-leaf font-medium">Hocanın değerlendirmesi</span>
        </span>
      </span>
      <Icon name="ileri" className="text-muted" />
    </a>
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
      <Icon name="ileri" className="text-muted" />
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
  const totals = TRACKS.map(t => ({ ...t, ...trackProgress(tutor, progress, t.id) }));
  const steps = PATH.filter(s => s.track === track);
  const next = nextSteps(tutor, progress, track, 1)[0];
  const at = next ? steps.indexOf(next) : 0;
  const visible = all ? steps : steps.slice(Math.max(0, at - 2), at + 6);
  const locked = track === "anlama" && !unlocked;
  return (
    <details className="card px-4 sm:px-6 py-3">
      <summary className="flex items-center gap-3 min-h-12">
        <span className="text-2xl text-leaf"><Icon name="pusula" /></span>
        <span className="flex-1 min-w-0"><span className="block font-display font-bold text-xl leading-tight">Yol haritası</span>
          <span className="block text-muted text-sm">{totals.reduce((n, t) => n + t.done, 0)}/{totals.reduce((n, t) => n + t.total, 0)} ders tamam; istediğin dersi buradan aç</span></span>
        <span className="chevron text-muted"><Icon name="asagi" /></span>
      </summary>
      <div className="grid sm:grid-cols-2 gap-2.5 my-4">
        {totals.map(t => (
          <button key={t.id} type="button" aria-pressed={track === t.id} onClick={() => { setTrack(t.id); setAll(false); }}
            className={`card-soft p-3.5 text-start cursor-pointer ${track === t.id ? "!border-leaf" : ""}`}>
            <span className="flex items-center justify-between font-semibold mb-1.5"><span>{t.title}</span><span className="text-muted text-sm tabular-nums">{t.done}/{t.total}</span></span>
            <Bar value={t.pct} tone={t.id === "anlama" ? "gold" : undefined} label={t.title} />
            <span className="block text-muted text-sm mt-1.5">{t.text}</span>
          </button>
        ))}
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
                <span className={`text-lg ${done || current ? "text-leaf" : "text-gold"}`}><Icon name={done ? "onayDaire" : current ? "play" : "ayet"} /></span>
                <span className="flex-1 min-w-0">
                  <span className={`block ${current ? "font-semibold" : ""}`}><Rich text={step.title} /></span>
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
    </details>
  );
}
