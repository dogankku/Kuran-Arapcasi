// Hocanın defteri: öğrenme yolu (okuma + anlama), biten dersler, tekrar günleri, eksikler ve seviye testinin sonucu.
// Sorular lib/drills.ts, günlük plan lib/plan.ts, hocanın sözleri lib/coach.ts dosyasındadır.
import type { GrammarTopic, ProgressMap, SentenceAnalysis, Word } from "@/data/types";
import type { Letter, ReadingLesson } from "@/data/readingTypes";
import { READING } from "@/data/reading";
import { grammarTopics } from "@/data/grammar";
import { sentenceAnalyses } from "@/data/sentences";
import { WORD_LESSONS } from "@/data/generated/vocabStats";
import { SENTENCE_WORDS } from "@/data/generated/sentenceWords";
import { addDays, dayOf, startOfDayIso } from "@/lib/day";
import { isStudied, wordById } from "@/lib/learning";

export const TUTOR_STORAGE_KEY = "ayet-hoca-v1";
export type Track = "okuma" | "anlama";

export type Mistake = { key: string; label: string; count: number; last: string; stepId?: string };

export type TutorState = {
  v: 1;
  placementDone: boolean;
  /** Öğrencinin seçtiği günlük süre; hoca kendisi belirliyorsa başlangıç değeridir */
  minutes: number;
  done: Record<string, { score: number; at: string; viaPlacement?: boolean }>;
  mistakes: Record<string, Mistake>;
  review: Record<string, { due: string; interval: number }>;
  sessions: number;
  lastSessionAt: string | null;
};

export function emptyTutor(): TutorState {
  return { v: 1, placementDone: false, minutes: 15, done: {}, mistakes: {}, review: {}, sessions: 0, lastSessionAt: null };
}

const isRecord = (x: unknown): x is Record<string, unknown> => !!x && typeof x === "object" && !Array.isArray(x);

export function normalizeTutor(x: unknown): TutorState {
  const base = emptyTutor();
  if (!isRecord(x)) return base;
  const o = x as Partial<TutorState>;
  return {
    ...base, ...o, v: 1,
    done: isRecord(o.done) ? o.done as TutorState["done"] : {},
    mistakes: isRecord(o.mistakes) ? o.mistakes as TutorState["mistakes"] : {},
    review: isRecord(o.review) ? o.review as TutorState["review"] : {},
    minutes: typeof o.minutes === "number" && o.minutes >= 5 && o.minutes <= 120 ? Math.round(o.minutes) : base.minutes,
    sessions: typeof o.sessions === "number" ? o.sessions : 0,
  };
}

// ─── Öğrenme yolu ───────────────────────────────────────────────────────────

export type StepKind = "reading" | "words" | "grammar" | "sentence";
export type Step = {
  id: string;
  track: Track;
  kind: StepKind;
  title: string;
  subtitle: string;
  /** Yaklaşık süre, dakika */
  minutes: number;
  lessonId?: string;
  wordIds?: number[];
  grammarId?: number;
  sentenceId?: number;
};

export const READING_ORDER = [
  "H1", "H2", "H3", "H4", "H5", "H6", "H7", "H8", "B1",
  "K1", "K2", "K3", "K4", "K5", "K6", "K7", "K8",
  "P1", "T1", "P112", "T2", "P113", "T4", "P111", "T3", "P114", "T5", "P108", "T7", "P103", "T6", "P110",
  "T8", "P109", "P106", "P105", "P107",
];
/** Bu ders bitince anlama yolu açılır (harekeli okuyabilmek yeterli). */
export const UNDERSTANDING_UNLOCK = "K3";

export const lessonById: Record<string, ReadingLesson> = Object.fromEntries(READING.lessons.map(l => [l.id, l]));
export const letterByChar: Record<string, Letter> = Object.fromEntries(READING.letters.map(l => [l.char, l]));
export const grammarById: ReadonlyMap<number, GrammarTopic> = new Map(grammarTopics.map(g => [g.id, g]));
export const sentenceById: ReadonlyMap<number, SentenceAnalysis> = new Map(sentenceAnalyses.map(s => [s.id, s]));

export const letterLabel = (l: Letter) => `${l.name} · ${l.sound}`;
const cap = (x: string) => x.charAt(0).toLocaleUpperCase("tr-TR") + x.slice(1);
export const lessonLabel = (id: string) => cap(lessonById[id]?.title ?? id);

const UNIT_LABEL: Record<string, string> = { harfler: "Harfler", harekeler: "Harekeler", tecvid: "Tecvid", pratik: "Sure okuma" };

/**
 * Ayet analizi, kelimelerinin dörtte üçü öğretilince yola girer. Kartı olmayan kelimeler (0) yüzünden
 * bu orana ulaşamayan ayetler, kartlı kelimeleri bitince bir sonraki kademede gelir.
 */
function isReady(s: SentenceAnalysis, taught: ReadonlySet<number>, level: number): boolean {
  const ids = SENTENCE_WORDS[`s${s.id}`] ?? [];
  if (level < s.level) return false;
  if (ids.filter(id => taught.has(id)).length >= ids.length * 0.75) return true;
  return level > s.level && ids.every(id => id === 0 || taught.has(id));
}

function buildPath(): Step[] {
  const reading: Step[] = READING_ORDER.filter(id => lessonById[id]).map(id => {
    const l = lessonById[id];
    return { id: `r:${id}`, track: "okuma", kind: "reading", lessonId: id, title: l.title, subtitle: UNIT_LABEL[l.unit], minutes: 5 };
  });

  const grammarStep = (g: GrammarTopic): Step =>
    ({ id: `g:${g.id}`, track: "anlama", kind: "grammar", grammarId: g.id, title: `Gramer: ${g.title}`, subtitle: "Gramer", minutes: 5 });
  const sentenceStep = (s: SentenceAnalysis): Step =>
    ({ id: `s:${s.id}`, track: "anlama", kind: "sentence", sentenceId: s.id, title: `Ayet: ${s.title}`, subtitle: "Ayet analizi", minutes: 3 });

  // Her kademenin gramer konuları, o kademenin kelime derslerine eşit aralıkla dağıtılır.
  const grammarAfter = new Map<number, GrammarTopic[]>();
  for (const level of [1, 2, 3] as const) {
    const lessons = WORD_LESSONS.map((l, i) => ({ l, i })).filter(x => x.l.level === level).map(x => x.i);
    const topics = grammarTopics.filter(g => g.level === level);
    topics.forEach((topic, t) => {
      const at = lessons[Math.max(0, Math.floor(((t + 1) * lessons.length) / topics.length) - 1)];
      grammarAfter.set(at, [...(grammarAfter.get(at) ?? []), topic]);
    });
  }

  const understanding: Step[] = [];
  const taught = new Set<number>();
  let waiting = [...sentenceAnalyses];
  WORD_LESSONS.forEach((lesson, i) => {
    lesson.words.forEach(id => taught.add(id));
    understanding.push({
      id: `k:${i + 1}`, track: "anlama", kind: "words", wordIds: lesson.words, minutes: 5,
      title: `Kelimeler: ${lesson.title}`,
      subtitle: lesson.words.slice(0, 3).map(id => wordById.get(id)?.turkish_meaning.split(" / ")[0]).join(", ") + "…",
    });
    for (const topic of grammarAfter.get(i) ?? []) understanding.push(grammarStep(topic));
    const ready = waiting.filter(s => isReady(s, taught, lesson.level)).slice(0, 2);
    for (const s of ready) understanding.push(sentenceStep(s));
    waiting = waiting.filter(s => !ready.includes(s));
  });
  understanding.push(...waiting.map(sentenceStep));
  return [...reading, ...understanding];
}

export const PATH: readonly Step[] = buildPath();
const stepById: ReadonlyMap<string, Step> = new Map(PATH.map(s => [s.id, s]));
export const stepOf = (id: string): Step | undefined => stepById.get(id);

/** Kelime dersi, kelimeleri başka bir yoldan (kart, test) çalışılmışsa da bitmiş sayılır. */
export function isDone(state: TutorState, step: Step, progress: ProgressMap): boolean {
  if (state.done[step.id]) return true;
  return step.kind === "words" && !!step.wordIds?.every(id => isStudied(progress[id]));
}
export function understandingUnlocked(state: TutorState): boolean {
  return !!state.done[`r:${UNDERSTANDING_UNLOCK}`];
}

export function nextSteps(state: TutorState, progress: ProgressMap, track: Track, count: number): Step[] {
  if (track === "anlama" && !understandingUnlocked(state)) return [];
  return PATH.filter(s => s.track === track && !isDone(state, s, progress)).slice(0, count);
}

export function trackProgress(state: TutorState, progress: ProgressMap, track: Track) {
  const all = PATH.filter(s => s.track === track);
  const done = all.filter(s => isDone(state, s, progress)).length;
  return { done, total: all.length, pct: all.length ? Math.round((done / all.length) * 100) : 0 };
}

// ─── Eksik takibi ───────────────────────────────────────────────────────────

export function recordMistake(state: TutorState, key: string, label: string, stepId?: string): TutorState {
  const m = state.mistakes[key];
  return {
    ...state,
    mistakes: { ...state.mistakes, [key]: { key, label, stepId: stepId ?? m?.stepId, count: (m?.count ?? 0) + 1, last: new Date().toISOString() } },
  };
}

export function recordCorrect(state: TutorState, key: string): TutorState {
  const m = state.mistakes[key];
  if (!m) return state;
  const mistakes = { ...state.mistakes };
  if (m.count <= 1) delete mistakes[key];
  else mistakes[key] = { ...m, count: m.count - 1 };
  return { ...state, mistakes };
}

export function completeStep(state: TutorState, stepId: string, score: number, isReview = false, today: string = dayOf()): TutorState {
  const prev = state.review[stepId];
  const interval = isReview && prev
    ? (score >= 0.8 ? Math.round(prev.interval * 2.5) : 1)
    : (score >= 0.9 ? 3 : 1);
  const review = { ...state.review };
  if (interval > 60) delete review[stepId];
  else review[stepId] = { due: startOfDayIso(addDays(today, interval)), interval };
  return {
    ...state,
    done: { ...state.done, [stepId]: { score: Math.max(score, state.done[stepId]?.score ?? 0), at: new Date().toISOString() } },
    review,
  };
}

export function finishSession(state: TutorState): TutorState {
  return { ...state, sessions: state.sessions + 1, lastSessionAt: new Date().toISOString() };
}

// ─── Seviye testinin sonucu ─────────────────────────────────────────────────

/**
 * Başlangıç dersi: art arda gelen üç sorudan en az ikisinin yanlış olduğu ilk yer.
 * Tek bir yanlış kişiyi baştan başlatmaz; yalnız o ders yola geri konur.
 */
export function applyPlacement(state: TutorState, wrongLessons: readonly string[]): { state: TutorState; start: string | null; repeat: string[] } {
  const asked = [...new Set(READING.placement.map(q => q.lesson))].sort((a, b) => READING_ORDER.indexOf(a) - READING_ORDER.indexOf(b));
  const isWrong = (lesson: string) => wrongLessons.includes(lesson);
  const gap = asked.findIndex((lesson, i) => isWrong(lesson) && asked.slice(i, i + 3).filter(isWrong).length >= 2);
  // Harfler tek soruyla yoklanır: 1. harf dersi yanlışsa diğer harf dersleri de sırayla çalışılır
  const start = gap >= 0 ? asked[gap] : "P1";
  const startAt = READING_ORDER.indexOf(start);
  const repeat = wrongLessons.filter(l => READING_ORDER.indexOf(l) >= 0 && READING_ORDER.indexOf(l) < startAt);
  const now = new Date().toISOString();
  const done = { ...state.done };
  for (const id of READING_ORDER.slice(0, startAt)) {
    // Sure okuma dersleri atlanmaz: seviye testi onları yoklamaz
    if (!repeat.includes(id) && !id.startsWith("P")) done[`r:${id}`] = { score: 1, at: now, viaPlacement: true };
  }
  return { state: { ...state, done, placementDone: true }, start, repeat };
}
