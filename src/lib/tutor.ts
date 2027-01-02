// Hoca: seviye testi, sıralı öğrenme yolu (okuma + anlama), günlük plan, eksik takibi ve aralıklı tekrar.
import type { GrammarTopic, ProgressMap, SentenceAnalysis, Word } from "@/data/types";
import type { Letter, ReadingLesson } from "@/data/readingTypes";
import { READING } from "@/data/reading";
import { grammarTopics } from "@/data/grammar";
import { sentenceAnalyses } from "@/data/sentences";
import { WORD_LESSONS } from "@/data/generated/vocabStats";
import { SENTENCE_WORDS } from "@/data/generated/sentenceWords";
import { CONJUGATION } from "@/data/generated/conjugation";
import { PRACTICE } from "@/data/generated/practice";
import { addDays, dayOf, daysBetween, startOfDayIso } from "@/lib/day";
import { dueWords, isStudied, orderedWords, wordById } from "@/lib/learning";
import { recitationOf, wordUrl, type WordPlace } from "@/lib/audio";
import { buildQuestion, clash, shuffle, unique, type QuizMode } from "@/lib/quiz";
import { personLabel } from "@/lib/morph";

export const TUTOR_STORAGE_KEY = "ayet-hoca-v1";
export type Minutes = 10 | 25 | 60;
export type Track = "okuma" | "anlama";

export type Mistake = { key: string; label: string; count: number; last: string; stepId?: string };

export type TutorState = {
  v: 1;
  placementDone: boolean;
  minutes: Minutes;
  done: Record<string, { score: number; at: string; viaPlacement?: boolean }>;
  mistakes: Record<string, Mistake>;
  review: Record<string, { due: string; interval: number }>;
  sessions: number;
  lastSessionAt: string | null;
};

export function emptyTutor(): TutorState {
  return { v: 1, placementDone: false, minutes: 25, done: {}, mistakes: {}, review: {}, sessions: 0, lastSessionAt: null };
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
    minutes: o.minutes === 10 || o.minutes === 25 || o.minutes === 60 ? o.minutes : 25,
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

const READING_ORDER = [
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

// ─── Günlük plan ────────────────────────────────────────────────────────────

export type PlanItem =
  | { type: "step"; step: Step; isReview?: boolean }
  | { type: "words-review"; wordIds: number[] }
  | { type: "mistakes"; keys: string[] };

const PLAN_SIZE: Record<Minutes, { okuma: number; anlama: number; reviewWords: number; reviewSteps: number }> = {
  10: { okuma: 1, anlama: 1, reviewWords: 8, reviewSteps: 0 },
  25: { okuma: 1, anlama: 2, reviewWords: 15, reviewSteps: 1 },
  60: { okuma: 2, anlama: 5, reviewWords: 30, reviewSteps: 2 },
};

export function planMinutes(item: PlanItem): number {
  if (item.type === "step") return item.step.minutes;
  return item.type === "mistakes" ? 2 : Math.max(1, Math.round(item.wordIds.length / 6));
}

export function buildDailyPlan(state: TutorState, progress: ProgressMap, today: string = dayOf()): PlanItem[] {
  const size = PLAN_SIZE[state.minutes];
  const plan: PlanItem[] = [];

  const due = dueWords(progress, today).slice(0, size.reviewWords).map(w => w.id);
  if (due.length) plan.push({ type: "words-review", wordIds: due });

  const mistakes = studiedMistakes(state).filter(m => !m.key.startsWith("word:")).slice(0, 4).map(m => m.key);
  if (mistakes.length >= 2) plan.push({ type: "mistakes", keys: mistakes });

  const dueSteps = Object.entries(state.review)
    .filter(([, r]) => dayOf(r.due) <= today)
    .sort((a, b) => a[1].due.localeCompare(b[1].due))
    .map(([id]) => stepById.get(id))
    .filter((s): s is Step => !!s && s.kind !== "words") // kelimelerin kendi tekrar takvimi var
    .slice(0, size.reviewSteps);
  for (const step of dueSteps) plan.push({ type: "step", step, isReview: true });

  const anlama = nextSteps(state, progress, "anlama", size.anlama);
  // Anlama yolu henüz kilitliyse o süre okumaya ayrılır
  const okuma = nextSteps(state, progress, "okuma", size.okuma + (anlama.length === 0 && state.minutes !== 10 ? 1 : 0));
  if (state.minutes === 10 && okuma.length && anlama.length) {
    plan.push({ type: "step", step: state.sessions % 2 === 0 ? okuma[0] : anlama[0] }); // kısa günlerde dönüşümlü
  } else {
    for (const step of okuma) plan.push({ type: "step", step });
    for (const step of anlama) plan.push({ type: "step", step });
  }
  return plan;
}

export function studiedToday(state: TutorState, today: string = dayOf()): boolean {
  return !!state.lastSessionAt && dayOf(state.lastSessionAt) === today;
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

/** Eksik, henüz işlenmemiş bir dersin konusuysa tekrar edilmez (önce öğretilir). */
function mistakeIsStudied(state: TutorState, key: string): boolean {
  const [type, a] = key.split(":");
  const lessonDone = (find: (l: ReadingLesson) => boolean) => {
    const l = READING.lessons.find(find);
    return !l || !!state.done[`r:${l.id}`];
  };
  if (type === "lesson") return !!state.done[`r:${a}`];
  if (type === "letter") return lessonDone(x => x.kind === "letters" && !!x.letters?.includes(a));
  if (type === "rule") return lessonDone(x => x.kind === "rules" && !!x.rules?.includes(a));
  if (type === "ayah") return !!state.done[`r:P${a}`];
  return true; // kelime, gramer ve ayet analizleri soruldukları anda işlenmiş sayılır
}

export function studiedMistakes(state: TutorState): Mistake[] {
  return Object.values(state.mistakes)
    .filter(m => mistakeIsStudied(state, m.key) && drillsForMistakes([m.key]).length > 0)
    .sort((a, b) => b.count - a.count || b.last.localeCompare(a.last));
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

// ─── Alıştırma üretimi ──────────────────────────────────────────────────────

export type Drill = {
  id: string;
  prompt: string;
  /** Büyük gösterilecek metin */
  text?: string;
  textArabic?: boolean;
  /** Dinletilecek kayıtlar */
  audio?: string[];
  options: string[];
  optionsArabic?: boolean;
  answer: string;
  explain?: string;
  /** Cevaptan sonra gösterilecek Arapça (açıklamanın içinde karışmasın diye ayrı) */
  explainArabic?: string;
  mistakeKey: string;
  mistakeLabel: string;
  wordId?: number;
};

const wordAudio = (place: WordPlace | null | undefined): string[] | undefined => (place ? [wordUrl(place)] : undefined);

/** Doğru cevapla anlamı örtüşen seçenek ("hakkında, -den" yanında "-den") konmaz. */
function options(correct: string, pool: string[], count = 4): string[] {
  return shuffle([correct, ...shuffle(unique(pool.filter(x => x && x !== correct && !clash(x, correct)))).slice(0, count - 1)]);
}

/** Şekil ya da ses olarak karıştırılan harf grupları */
const CONFUSABLE: string[][] = [
  ["ب", "ت", "ث", "ن", "ي"], ["ج", "ح", "خ"], ["د", "ذ"], ["ر", "ز"], ["س", "ش"], ["ص", "ض"],
  ["ط", "ظ"], ["ع", "غ"], ["ف", "ق"], ["ك", "ل"], ["س", "ث", "ص"], ["ح", "ه"], ["ك", "ق"], ["ز", "ذ", "ظ"], ["ء", "ع"],
];
function confusablesOf(char: string): string[] {
  return unique(CONFUSABLE.filter(g => g.includes(char)).flat().filter(c => c !== char && letterByChar[c]));
}

export const letterLabel = (l: Letter) => `${l.name} (${l.sound})`;

function firstLetter(arabic: string): string {
  const char = arabic.replace(/[\u064B-\u0670\u06D6-\u06ED]/g, "").replace(/^ٱ/, "ا")[0];
  return "أإآا".includes(char) ? "ا" : char;
}

/** Karıştırılan seçenekler öne, kalanlar arkaya: her soruda en az bir zor çeldirici bulunur. */
function optionsWith(correct: string, hard: string[], rest: string[], count = 4): string[] {
  const fits = (x: string) => x !== correct && !clash(x, correct);
  const picked = unique([...shuffle(hard.filter(fits)).slice(0, count - 1), ...shuffle(rest.filter(fits))]).slice(0, count - 1);
  return shuffle([correct, ...picked]);
}

export function lessonDrills(lesson: ReadingLesson): Drill[] {
  const out: Drill[] = [];
  if (lesson.kind === "letters" && lesson.letters) {
    const names = READING.letters.map(letterLabel);
    const chars = READING.letters.map(l => l.char);
    // Tek harflik derste (hemze) karıştırılan harfler de sorulur
    const practice = lesson.letters.length >= 3 ? lesson.letters : unique([...lesson.letters, ...lesson.letters.flatMap(confusablesOf), "ا"]);
    for (const char of practice) {
      const letter = letterByChar[char];
      const close = confusablesOf(char);
      const common = { mistakeKey: `letter:${char}`, mistakeLabel: `${char} harfi (${letter.name})` };
      out.push({
        ...common, id: `${lesson.id}:name:${char}`, prompt: "Bu harfin adı ne?", text: char, textArabic: true,
        options: optionsWith(letterLabel(letter), close.map(c => letterLabel(letterByChar[c])), names), answer: letterLabel(letter),
        explain: letter.tip,
      });
      out.push({
        ...common, id: `${lesson.id}:char:${char}`, prompt: `Hangisi "${letter.name}" harfi?`,
        options: optionsWith(char, close, chars), optionsArabic: true, answer: char, explain: letter.tip,
      });
      if (letter.example.audio && firstLetter(letter.example.ar) === char) {
        out.push({
          ...common, id: `${lesson.id}:listen:${char}`, prompt: "Dinle: bu kelime hangi harfle başlıyor?",
          // Elif ile hemzenin sesi aynıdır; dinleme sorusunda yan yana gelmezler
          audio: wordAudio(letter.example.audio), options: optionsWith(char, close, chars.filter(c => !(char === "ا" ? c === "ء" : char === "ء" && c === "ا"))), optionsArabic: true, answer: char,
          explain: `${letter.example.tr}: ${letter.name} ile başlar.`, explainArabic: letter.example.ar,
        });
      }
    }
    return shuffle(out);
  }
  if (lesson.kind === "rules" && lesson.items && lesson.rules) {
    const rules = lesson.rules;
    for (const item of lesson.items) {
      if (!item.rule) continue;
      out.push({
        id: `${lesson.id}:${item.ar}`, prompt: "Bu örnekte hangi kural var?", text: item.ar, textArabic: true,
        audio: wordAudio(item.audio) ?? recitationOf(item.ar) ?? undefined,
        options: options(item.rule, rules), answer: item.rule,
        explain: [item.tr, item.note].filter(Boolean).join(" · "),
        mistakeKey: `rule:${item.rule}`, mistakeLabel: `Kural: ${item.rule}`,
      });
    }
    return shuffle(out).slice(0, 12);
  }
  if ((lesson.kind === "syllables" || lesson.kind === "forms") && lesson.items) {
    const pool = lesson.items.map(i => i.tr);
    for (const item of lesson.items) {
      out.push({
        id: `${lesson.id}:${item.ar}`, prompt: "Nasıl okunur?", text: item.ar, textArabic: true,
        audio: undefined, // ses, cevabı ele verir; cevaptan sonra çalınır
        options: options(item.tr, pool), answer: item.tr,
        explain: item.note, mistakeKey: `lesson:${lesson.id}`, mistakeLabel: lessonLabel(lesson.id),
      });
    }
    if (lesson.kind === "forms") {
      out.push({
        id: `${lesson.id}:noconnect`, prompt: "Hangi harf kendinden sonraki harfe BAĞLANMAZ?",
        options: shuffle(["ر", "ب", "م", "ل"]), optionsArabic: true, answer: "ر",
        explain: "Elif, dal, zel, ra, ze ve vav kendinden sonrakine bağlanmaz.", mistakeKey: `lesson:${lesson.id}`, mistakeLabel: "Bitişik yazım",
      });
    }
    return shuffle(out).slice(0, 10);
  }
  if (lesson.kind === "surah" && lesson.verses && lesson.surah) {
    const { surah, verses } = lesson;
    const pool = verses.flatMap(v => v.words);
    const spots = shuffle(verses.filter(v => v.words.length > 1).flatMap(v => v.words.map((word, i) => ({ verse: v, word, i }))));
    // Her ayetten en az bir kelime; kısa surelerde ikinci tur
    const first = verses.map(v => spots.find(s => s.verse === v)).filter((s): s is (typeof spots)[number] => !!s);
    const rest = spots.filter(s => !first.includes(s) && !first.some(f => f.word === s.word));
    for (const { verse, word, i } of [...first, ...rest.slice(0, Math.max(0, 6 - first.length))]) {
      out.push({
        id: `${lesson.id}:${verse.n}:${i}`, prompt: `${verse.n}. ayet. Dinle: hangi kelimeyi duydun?`,
        audio: wordAudio([surah, verse.n, i + 1]), options: options(word, pool), optionsArabic: true, answer: word,
        mistakeKey: `ayah:${surah}:${verse.n}`, mistakeLabel: `${lesson.title.replace("Okuma pratiği: ", "")} ${verse.n}. ayet`,
      });
    }
    return shuffle(out);
  }
  return out;
}

const cap = (x: string) => x.charAt(0).toLocaleUpperCase("tr-TR") + x.slice(1);
export const lessonLabel = (id: string) => cap(lessonById[id]?.title ?? id);

const wordMistake = (w: Word) => ({ mistakeKey: `word:${w.id}`, mistakeLabel: `${w.arabic} — ${w.turkish_meaning}`, wordId: w.id });

export function wordDrill(word: Word, mode: QuizMode, prefix: string): Drill | null {
  const recorded = recitationOf(word.arabic);
  if (mode === "listen" && !recorded) return null;
  const q = buildQuestion(word, mode);
  if (!q) return null;
  return {
    id: `${prefix}:${mode}:${word.id}`, prompt: q.prompt,
    text: q.question || undefined, textArabic: q.questionArabic,
    audio: mode === "reverse" || mode === "kind" || mode === "root" ? undefined : recorded ?? undefined,
    options: q.options, optionsArabic: q.optionsArabic, answer: q.answer,
    explain: `${word.transliteration} = ${word.turkish_meaning}. ${word.memory_hint}`, explainArabic: word.arabic,
    ...wordMistake(word),
  };
}

/** Yeni ders: her kelime önce anlamıyla, sonra tersinden ya da dinleyerek sorulur. */
export function newWordDrills(list: Word[]): Drill[] {
  const first = shuffle(list).map(w => wordDrill(w, "meaning", "yeni"));
  const second = shuffle(list).map((w, i) => (i % 2 ? wordDrill(w, "listen", "yeni") : null) ?? wordDrill(w, "reverse", "yeni"));
  return [...first, ...second].filter((d): d is Drill => !!d);
}

/** Tekrar: her kelime bir kez, karışık türde. */
export function reviewDrills(list: Word[]): Drill[] {
  const modes: QuizMode[] = ["meaning", "reverse", "listen"];
  return shuffle(list)
    .map((w, i) => wordDrill(w, modes[i % 3], "tekrar") ?? wordDrill(w, "meaning", "tekrar"))
    .filter((d): d is Drill => !!d);
}

// Gramer: tablolardan, gerçek çekimlerden ve örnek ayetlerden sorular
const ENDING: Record<string, string> = { "\u064F": "merfû (ötreli)", "\u064E": "mansup (üstünlü)", "\u0652": "meczum (sükunlu)" };
type Form = (typeof CONJUGATION)[number];
const conjugated = (accept: (f: Form) => boolean) => shuffle(CONJUGATION.filter(f => accept(f) && !(f.t === "muzari" && /نَّ$/.test(f.f)))).slice(0, 5); // pekiştirmeli ـنَّ ayrı konudur

type Kind = keyof typeof PRACTICE;
const KIND_OF: Record<string, string> = { isim: "isim", "özel isim": "isim", "sıfat": "isim", fiil: "fiil", "harf-i cer": "harf", "bağlaç": "harf" };
/** Gerçek Kur'an kelimeleriyle sınıflama soruları: her cevaptan dengeli sayıda. */
function practiceDrills(topic: GrammarTopic, kind: Kind, prompt: string, labels: Record<string, string>, why: Record<string, string>): Drill[] {
  const values = Object.keys(labels);
  const each = Math.ceil(6 / values.length);
  return shuffle(values.flatMap(v => shuffle(PRACTICE[kind].filter(x => x.v === v)).slice(0, each))).map((x): Drill => {
    const word = wordById.get(x.w)!;
    return {
      id: `g:${topic.id}:${kind}:${x.f}`, prompt, text: x.f, textArabic: true,
      audio: Array.from({ length: x.n ?? 1 }, (_, i) => wordUrl([x.a[0], x.a[1], x.a[2] + i])),
      options: values.map(v => labels[v]), answer: labels[x.v],
      explain: `${why[x.v] ?? ""} ${x.n ? "" : `${word.transliteration}: ${word.turkish_meaning} `}(${x.a[0]}:${x.a[1]})`.trim(),
      mistakeKey: `grammar:${topic.id}`, mistakeLabel: `Gramer: ${topic.title}`,
    };
  });
}

function conjugationDrills(topic: GrammarTopic, prefix: string): Drill[] {
  const common = { mistakeKey: `grammar:${topic.id}`, mistakeLabel: `Gramer: ${topic.title}` };
  const from = (f: Form) => {
    const w = wordById.get(f.w)!;
    return { explain: `Sözlükteki biçimi ${w.transliteration}: ${w.turkish_meaning} (${f.a[0]}:${f.a[1]}).`, explainArabic: w.arabic, audio: wordAudio(f.a) };
  };
  const person = (forms: Form[], clash: (p: string) => string[]) => forms.map((f): Drill => {
    const people = unique(CONJUGATION.filter(x => x.t === f.t).map(x => x.p)).filter(p => p !== f.p && !clash(f.p).includes(p));
    return {
      ...common, ...from(f), id: `${prefix}:kisi:${f.f}`, prompt: "Bu fiilin öznesi kim?", text: f.f, textArabic: true,
      options: options(personLabel(f.p), people.map(personLabel)), answer: personLabel(f.p),
    };
  });
  const choice = (forms: Form[], prompt: string, list: string[], answer: (f: Form) => string) => forms.map((f): Drill => ({
    ...common, ...from(f), id: `${prefix}:${prompt}:${f.f}`, prompt, text: f.f, textArabic: true, options: list, answer: answer(f),
  }));
  // تَفْعَلُ hem "sen" hem "o (dişil)" olduğundan ikisi aynı soruda seçenek olmaz
  const present = (p: string) => (p === "2MS" ? ["3FS"] : p === "3FS" ? ["2MS"] : []);
  const pairing = () => practiceDrills(topic, "ikili", "Bu iki kelime nasıl bağlanmış?",
    { tamlama: "isim tamlaması (-nın …-sı)", "sıfat": "sıfat (nasıl bir …)" },
    { tamlama: "Birinci kelimede ال ve tenvin yok, ikinci esreli: isim tamlaması.", "sıfat": "İkisi de aynı hâlde, ikisi de belirli ya da ikisi de belirsiz: isim + sıfat." });
  switch (topic.id) {
    case 1: return shuffle(orderedWords.slice(0, 120).filter(w => w.part_of_speech in KIND_OF)).sort((a, b) => a.part_of_speech.localeCompare(b.part_of_speech))
      .filter((w, i, all) => all.filter(x => KIND_OF[x.part_of_speech] === KIND_OF[w.part_of_speech]).indexOf(w) < 2)
      .map((w): Drill => ({ ...common, id: `${prefix}:tur:${w.id}`, prompt: "İsim mi, fiil mi, harf mi?", text: w.arabic, textArabic: true, audio: recitationOf(w.arabic) ?? undefined,
        options: ["isim", "fiil", "harf"], answer: KIND_OF[w.part_of_speech], explain: `${w.transliteration}: ${w.turkish_meaning} (${w.part_of_speech}).` }));
    case 2: return practiceDrills(topic, "hal", "Bu isim hangi hâlde?", { NOM: "merfû (ötreli)", ACC: "mansup (üstünlü)", GEN: "mecrur (esreli)" }, {});
    case 5: return practiceDrills(topic, "belirlilik", "Belirli mi, belirsiz mi?", { belirli: "belirli (bilinen o …)", belirsiz: "belirsiz (bir …)" },
      { belirli: "ال almış, tenvini yok.", belirsiz: "ال yok, tenvinli." });
    case 6: case 7: return pairing();
    case 21: return practiceDrills(topic, "cins", "Eril mi, dişil mi?", { eril: "eril", "dişil": "dişil" }, {});
    case 26: return practiceDrills(topic, "ortac", "Yapan mı, yapılan mı?", { yapan: "yapan (ism-i fâil)", "yapılan": "yapılan (ism-i mef'ûl)" }, {});
    case 34: return practiceDrills(topic, "yasak", "Yasak mı, olumsuz haber mi?", { yasak: "yasak (yapma!)", olumsuz: "haber (yapmazsın)" },
      { yasak: "Fiilin sonu düşmüş ya da sakin: yasak.", olumsuz: "Fiilin sonu duruyor (ötre ya da ـونَ): haber." });
    case 3: return choice(conjugated(f => !f.m && !f.e && /^(3MS|3MP|1P|2MS|2MP)$/.test(f.p)), "Bu fiil hangi biçimde?", ["mâzî (yaptı)", "muzari (yapar)", "emir (yap)"],
      f => f.t === "mazi" ? "mâzî (yaptı)" : f.t === "muzari" ? "muzari (yapar)" : "emir (yap)");
    case 9: return person(conjugated(f => f.t === "mazi" && !f.e), () => []);
    case 10: return person(conjugated(f => f.t === "muzari" && !f.m && !f.e), present);
    case 15: return person(conjugated(f => f.t === "emir"), () => []);
    case 29: return choice(conjugated(f => f.t !== "emir" && !f.m && f.p === "3MS"), "Etken mi, edilgen mi?", ["etken (yapan belli)", "edilgen (yapılan)"],
      f => (f.e ? "edilgen (yapılan)" : "etken (yapan belli)"));
    case 33: return choice(conjugated(f => f.t === "muzari" && !f.e && /^(3MS|3FS|2MS|1S|1P)$/.test(f.p) && f.f.slice(-1) in ENDING
      && ENDING[f.f.slice(-1)].startsWith(f.m === "nasb" ? "mansup" : f.m === "cezm" ? "meczum" : "merfû")), "Bu muzari hangi hâlde?", Object.values(ENDING), f => ENDING[f.f.slice(-1)]);
    default: return [];
  }
}

export function grammarDrills(topic: GrammarTopic): Drill[] {
  const common = { mistakeKey: `grammar:${topic.id}`, mistakeLabel: `Gramer: ${topic.title}` };
  const prefix = `g:${topic.id}`;
  const out: Drill[] = [];

  const table = topic.table;
  if (table?.quiz) {
    const [ask, answer, prompt] = table.quiz;
    const column = table.rows.map(r => r[answer]);
    const rows = table.rows.filter(r => r[ask] && r[answer] && table.rows.filter(x => x[ask] === r[ask]).length === 1);
    for (const row of shuffle(rows).slice(0, 4)) {
      out.push({
        ...common, id: `${prefix}:tablo:${row[ask]}`, prompt, text: row[ask], textArabic: table.arabic.includes(ask),
        options: options(row[answer], column), optionsArabic: table.arabic.includes(answer), answer: row[answer],
        explain: table.head.map((h, i) => (i === ask || i === answer || table.arabic.includes(i) ? "" : `${h}: ${row[i]}`)).filter(Boolean).join(" · ") || undefined,
        explainArabic: table.arabic.includes(answer) ? row[answer] : table.arabic.includes(ask) ? row[ask] : undefined,
      });
    }
  }
  out.push(...conjugationDrills(topic, prefix));

  // Örnek ayetler: anlam, önce aynı konunun diğer örnekleriyle karıştırılır
  const meanings = topic.examples.map(e => e.tr);
  const elsewhere = grammarTopics.filter(g => g.id !== topic.id && g.level <= topic.level).flatMap(g => g.examples.map(e => e.tr));
  for (const example of shuffle(topic.examples).slice(0, out.length ? 2 : 4)) {
    out.push({
      ...common, id: `${prefix}:ornek:${example.ar}`, prompt: "Bu ifadenin anlamı hangisi?", text: example.ar, textArabic: true,
      audio: recitationOf(example.ar) ?? undefined,
      options: optionsWith(example.tr, meanings, elsewhere), answer: example.tr, explain: example.note ?? topic.memory_hint,
    });
  }
  return out.slice(0, 9);
}

export function sentenceDrills(s: SentenceAnalysis): Drill[] {
  const common = { mistakeKey: `sentence:${s.id}`, mistakeLabel: `Ayet: ${s.title}` };
  const own = s.tokens.map(t => t.meaning);
  const elsewhere = sentenceAnalyses.filter(x => x.id !== s.id).flatMap(x => x.tokens.map(t => t.meaning));
  const tokens = s.tokens.filter((t, i) => s.tokens.findIndex(x => x.arabic === t.arabic) === i);
  const out = shuffle(tokens).slice(0, 4).map((t): Drill => ({
    ...common, id: `s:${s.id}:${t.arabic}`, prompt: "Bu kelimenin ayetteki anlamı?", text: t.arabic, textArabic: true,
    audio: recitationOf(t.arabic) ?? undefined,
    options: optionsWith(t.meaning, own, elsewhere), answer: t.meaning, explain: [t.role, t.note].filter(Boolean).join(" · "),
  }));
  out.push({
    ...common, id: `s:${s.id}:hepsi`, prompt: "Ayetin anlamı hangisi?", text: s.arabic, textArabic: true, audio: sentenceAudio(s) ?? undefined,
    options: options(s.turkish, sentenceAnalyses.filter(x => x.id !== s.id && x.level <= s.level + 1).map(x => x.turkish), 3), answer: s.turkish, explain: s.explanation,
  });
  return out;
}

export function sentenceAudio(s: SentenceAnalysis): string[] | null {
  const lists = (s.parts ?? [{ ar: s.arabic }]).map(p => recitationOf(p.ar));
  return lists.every((l): l is string[] => !!l) ? lists.flat() : null;
}

/** Eksik listesinden hedefli alıştırma üretir; karşılığı kalmamış eski kayıtlar boş döner. */
export function drillsForMistakes(keys: string[], limit = 12): Drill[] {
  const out: Drill[] = [];
  for (const key of keys) {
    const [type, a] = key.split(":");
    if (type === "letter" || type === "rule" || type === "ayah") {
      const lesson = type === "ayah" ? lessonById[`P${a}`]
        : READING.lessons.find(l => (type === "letter" ? l.letters?.includes(a) : l.rules?.includes(a)));
      if (lesson) out.push(...lessonDrills(lesson).filter(d => d.mistakeKey === key));
    } else if (type === "lesson" && lessonById[a]) out.push(...lessonDrills(lessonById[a]).slice(0, 4));
    else if (type === "word" && wordById.has(Number(a))) {
      const word = wordById.get(Number(a))!;
      out.push(...[wordDrill(word, "meaning", "eksik"), wordDrill(word, "reverse", "eksik")].filter((d): d is Drill => !!d));
    } else if (type === "grammar" && grammarById.has(Number(a))) out.push(...grammarDrills(grammarById.get(Number(a))!).slice(0, 4));
    else if (type === "sentence" && sentenceById.has(Number(a))) out.push(...sentenceDrills(sentenceById.get(Number(a))!).slice(0, 3));
  }
  return shuffle(out).slice(0, limit);
}

export function stepDrills(step: Step): Drill[] {
  if (step.kind === "reading" && step.lessonId) return lessonDrills(lessonById[step.lessonId]);
  if (step.kind === "words" && step.wordIds) return newWordDrills(step.wordIds.map(id => wordById.get(id)).filter((w): w is Word => !!w));
  if (step.kind === "grammar") return grammarDrills(grammarById.get(step.grammarId!)!);
  return sentenceDrills(sentenceById.get(step.sentenceId!)!);
}

// ─── Seviye testi ───────────────────────────────────────────────────────────

export const UNKNOWN = "Bilmiyorum";

/** Okuma soruları (derslerin sırasıyla) ve her kademeden birkaç kelime. */
export function placementDrills(wordCount = 10): { reading: Drill[]; words: Drill[] } {
  const order = (lesson: string) => READING_ORDER.indexOf(lesson);
  const reading = [...READING.placement].sort((a, b) => order(a.lesson) - order(b.lesson)).map((q): Drill => ({
    id: q.id, prompt: q.q, text: q.ar || undefined, textArabic: true,
    options: [...shuffle(q.options), UNKNOWN], optionsArabic: false, answer: q.answer,
    mistakeKey: `lesson:${q.lesson}`, mistakeLabel: lessonLabel(q.lesson),
  }));
  const pool = orderedWords.slice(0, 400);
  const step = Math.floor(pool.length / wordCount);
  const words = Array.from({ length: wordCount }, (_, i) => pool[i * step + Math.floor(Math.random() * step)])
    .map(w => wordDrill(w, "meaning", "seviye")!)
    .map(d => ({ ...d, options: [...d.options.filter(o => o === d.answer), ...d.options.filter(o => o !== d.answer).slice(0, 2)] }))
    .map(d => ({ ...d, options: [...shuffle(d.options), UNKNOWN], audio: undefined }));
  return { reading, words };
}

/**
 * Başlangıç dersi: art arda gelen üç sorudan en az ikisinin yanlış olduğu ilk yer.
 * Tek bir yanlış kişiyi baştan başlatmaz; yalnız o ders yola geri konur.
 */
export function applyPlacement(state: TutorState, wrongLessons: readonly string[]): { state: TutorState; start: string | null; repeat: string[] } {
  const asked = unique([...READING.placement].map(q => q.lesson).sort((a, b) => READING_ORDER.indexOf(a) - READING_ORDER.indexOf(b)));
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

// ─── Hocanın sözleri ────────────────────────────────────────────────────────

export function coachGreeting(name: string, state: TutorState, progress: ProgressMap): string {
  const call = name.trim() ? `, ${name.trim()}` : "";
  if (!state.placementDone) {
    return `Esselâmü aleyküm${call}. Önce nereden başlayacağımızı bulalım: 5 dakikalık bir seviye testi yapacağız. Bildiklerini atlayıp eksik olduğun yerden devam edeceğiz.`;
  }
  const days = state.lastSessionAt ? daysBetween(dayOf(state.lastSessionAt), dayOf()) : null;
  const parts: string[] = [days !== null && days > 2 ? `Tekrar hoş geldin${call}.` : `Hoş geldin${call}.`];
  const due = dueWords(progress).length;
  if (days !== null && days > 2 && due > 20) parts.push(`${due} kelimenin tekrarı birikmiş; hepsini bir günde bitirmen gerekmez, en gecikenlerden başlıyoruz.`);
  if (!understandingUnlocked(state)) parts.push("Uzatma harflerini bitirince kelime ve gramer dersleri de açılacak.");
  const weak = studiedMistakes(state)[0];
  if (weak) parts.push(`En çok zorlandığın konu: ${weak.label}.`);
  return parts.join(" ");
}

export function coachAfterSession(score: number, wrongLabels: string[]): string {
  const pct = Math.round(score * 100);
  const weak = unique(wrongLabels).slice(0, 3).join(" · ");
  if (pct >= 90) return `%${pct} doğru, çok güzel. Yarın kısa bir tekrarla bugünkü konuları yerleştireceğiz.`;
  if (pct >= 70) return `%${pct} doğru. ${weak ? `Biraz daha çalışacağımız konular: ${weak}. ` : ""}Bunları eksik listene ekledim.`;
  return `%${pct} doğru. Bu konular tekrar istiyor${weak ? `: ${weak}` : ""}. Eksik listene ekledim, yarın yeniden önüne getireceğim.`;
}
