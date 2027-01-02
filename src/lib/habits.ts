// Öğrenci takibi: her cevaptan ve dersten alışkanlıkları ve beceri profilini çıkarır.
// Hepsi bu cihazda hesaplanır ve saklanır; hiçbir yere gönderilmez.
import { addDays, dayOf, daysBetween } from "@/lib/day";
import { ANCHOR_GROUPS, type AnchorGroup } from "@/lib/anchors";

export const HABITS_KEY = "ayet-aliskanlik-v1";

export type Skill = "harf" | "okuma" | "tecvid" | "anlam" | "hatirlama" | "dinleme" | "gramer" | "ayet";
export const SKILLS: Skill[] = ["harf", "okuma", "tecvid", "anlam", "hatirlama", "dinleme", "gramer", "ayet"];
export const SKILL_INFO: Record<Skill, { title: string; text: string }> = {
  harf: { title: "Harf tanıma", text: "harfi görünce adını bilmek" },
  okuma: { title: "Harekeli okuma", text: "hece ve kelimeyi doğru seslendirmek" },
  tecvid: { title: "Tecvid kuralları", text: "örnekteki kuralı tanımak" },
  anlam: { title: "Kelimeyi anlama", text: "Arapçayı görünce anlamını bilmek" },
  hatirlama: { title: "Kelimeyi hatırlama", text: "Türkçesinden Arapçasını bulmak" },
  dinleme: { title: "Dinlediğini anlama", text: "hafızdan duyduğunu tanımak" },
  gramer: { title: "Gramer", text: "biçimi ve görevi ayırt etmek" },
  ayet: { title: "Ayeti anlama", text: "cümlenin bütününü kurmak" },
};

/** Öğrencinin amacı: okuma ve anlama derslerinin ağırlığını belirler */
export type Goal = "namaz" | "okuma" | "anlama";
export const GOALS: { id: Goal; title: string; text: string }[] = [
  { id: "namaz", title: "Namazda okuduğumu anlamak", text: "Kısa surelerin okunuşu ve anlamı birlikte ilerler" },
  { id: "okuma", title: "Kur'an okumayı öğrenmek", text: "Harfler, harekeler ve tecvid öne geçer" },
  { id: "anlama", title: "Kur'an'ı anlayarak okumak", text: "Kelime, gramer ve ayet analizi öne geçer" },
];
/** Yeni derslerde okuma yolunun payı */
export const READING_SHARE: Record<Goal, number> = { namaz: 0.5, okuma: 0.75, anlama: 0.25 };

/** [dakika (1970'ten beri), beceri sırası, doğru mu, cevap süresi (saniyenin onda biri)] */
type AnswerRow = [number, number, 0 | 1, number];
/** [başlangıç dakikası, çalışılan dakika, öğrenciye söylenen süre, bitti mi, bölümlerin olağan süresi] */
type SessionRow = [number, number, number, 0 | 1, number];
export type Confusion = { kind: "harf" | "kelime" | "kural"; a: string; b: string; count: number; last: string };
/** Bir surenin hafıza yolu: sonraki yürüyüşün günü, aralığı ve son yürüyüşte takılınan duraklar (ayet numaraları) */
export type PathState = { due: string; interval: number; slips: number[] };

export type Habits = {
  v: 1;
  goal: Goal | null;
  /** Günlük süreyi hoca mı belirliyor? */
  auto: boolean;
  answers: AnswerRow[];
  sessions: SessionRow[];
  /** gün → [cevap, doğru] */
  days: Record<string, [number, number]>;
  confusions: Record<string, Confusion>;
  /** Zamanı gelen tekrarlarda hatırlama: [doğru, toplam], eskiler ağırlığını yitirir */
  recall: [number, number];
  /** Okunan "anlayabileceğin ayet"ler → 0 anlamadım, 1 kısmen, 2 anladım */
  passages: Record<string, number>;
  /** Çapa türü → tekrar günü gelen kelimelerde [hatırlanan, sorulan], eskiler ağırlığını yitirir */
  anchors: Partial<Record<AnchorGroup, [number, number]>>;
  /** Çapası tazelenen kelime → gün */
  refreshed: Record<string, string>;
  /** Sure numarası → hafıza yolu */
  paths: Record<string, PathState>;
};

const KEEP_ANSWERS = 600;
const KEEP_SESSIONS = 60;
const KEEP_DAYS = 120;

export const emptyHabits = (): Habits => ({
  v: 1, goal: null, auto: true, answers: [], sessions: [], days: {}, confusions: {}, recall: [0, 0], passages: {}, anchors: {}, refreshed: {}, paths: {},
});

const isRecord = (x: unknown): x is Record<string, unknown> => !!x && typeof x === "object" && !Array.isArray(x);
const numbers = (row: unknown, length: number): row is number[] => Array.isArray(row) && row.length === length && row.every(n => typeof n === "number" && Number.isFinite(n));
const isDay = (x: unknown): x is string => typeof x === "string" && /^\d{4}-\d{2}-\d{2}$/.test(x);
/** Tablonun yalnız geçerli satırlarını alır */
const rows = (raw: unknown, valid: (value: unknown, key: string) => boolean) => (isRecord(raw) ? Object.fromEntries(Object.entries(raw).filter(([key, value]) => valid(value, key))) : {});

export function normalizeHabits(raw: unknown): Habits {
  const base = emptyHabits();
  if (!isRecord(raw)) return base;
  return {
    v: 1,
    goal: GOALS.some(g => g.id === raw.goal) ? raw.goal as Goal : null,
    auto: raw.auto !== false,
    answers: (Array.isArray(raw.answers) ? raw.answers : []).filter(r => numbers(r, 4) && r[1] >= 0 && r[1] < SKILLS.length).slice(-KEEP_ANSWERS) as AnswerRow[],
    sessions: (Array.isArray(raw.sessions) ? raw.sessions : []).filter(r => numbers(r, 5)).slice(-KEEP_SESSIONS) as SessionRow[],
    days: rows(raw.days, (row, day) => isDay(day) && numbers(row, 2)) as Habits["days"],
    confusions: rows(raw.confusions, c => isRecord(c) && typeof c.a === "string" && typeof c.b === "string" && typeof c.count === "number") as Habits["confusions"],
    recall: numbers(raw.recall, 2) ? [raw.recall[0], raw.recall[1]] : [0, 0],
    passages: rows(raw.passages, rate => typeof rate === "number") as Habits["passages"],
    anchors: rows(raw.anchors, (row, group) => (ANCHOR_GROUPS as string[]).includes(group) && numbers(row, 2)) as Habits["anchors"],
    refreshed: rows(raw.refreshed, isDay) as Habits["refreshed"],
    paths: rows(raw.paths, p => isRecord(p) && isDay(p.due) && typeof p.interval === "number" && Array.isArray(p.slips)) as Habits["paths"],
  };
}

// ─── Kayıt ──────────────────────────────────────────────────────────────────

export type AnswerEvent = {
  skill: Skill;
  correct: boolean;
  /** Sorunun görünmesinden cevaba kadar geçen süre */
  ms: number;
  /** Tekrar günü gelmiş bir kelimenin sorusu mu? (dinleme soruları hafızayı değil kulağı ölçer, sayılmaz) */
  recall?: boolean;
  /** Yanlışta seçilen ile doğrusu arasındaki karışıklık */
  confusion?: Pick<Confusion, "kind" | "a" | "b"> | null;
  /** Sorulan kelimenin çapa türü */
  anchor?: AnchorGroup;
};

export const confusionKey = (c: Pick<Confusion, "kind" | "a" | "b">): string => `${c.kind}:${[c.a, c.b].sort().join("|")}`;

/** İkisi bir kez daha karıştı */
export function addConfusion(h: Habits, pair: Pick<Confusion, "kind" | "a" | "b">, now: Date = new Date()): Habits {
  const key = confusionKey(pair);
  return { ...h, confusions: { ...h.confusions, [key]: { ...pair, count: Math.min(6, (h.confusions[key]?.count ?? 0) + 1), last: now.toISOString() } } };
}
/** İkisi doğru ayırt edildi */
function easeConfusion(h: Habits, pair: Pick<Confusion, "kind" | "a" | "b">): Habits {
  const key = confusionKey(pair);
  const old = h.confusions[key];
  if (!old) return h;
  const confusions = { ...h.confusions };
  if (old.count <= 1) delete confusions[key];
  else confusions[key] = { ...old, count: old.count - 1 };
  return { ...h, confusions };
}

export function logAnswer(old: Habits, e: AnswerEvent, now: Date = new Date()): Habits {
  const h = !e.confusion ? old : e.correct ? easeConfusion(old, e.confusion) : addConfusion(old, e.confusion, now);
  const day = dayOf(now);
  const [count, good] = h.days[day] ?? [0, 0];
  const days = { ...h.days, [day]: [count + 1, good + (e.correct ? 1 : 0)] as [number, number] };
  const names = Object.keys(days);
  if (names.length > KEEP_DAYS) delete days[names.sort()[0]];
  const counts = e.recall && e.skill !== "dinleme";
  const tally = ([good, all]: [number, number] = [0, 0]): [number, number] => [good * 0.98 + (e.correct ? 1 : 0), all * 0.98 + 1];
  return {
    ...h, days,
    answers: [...h.answers, [Math.floor(now.getTime() / 60_000), SKILLS.indexOf(e.skill), e.correct ? 1 : 0, Math.round(Math.min(60_000, Math.max(0, e.ms)) / 100)] as AnswerRow].slice(-KEEP_ANSWERS),
    recall: counts ? tally(h.recall) : h.recall,
    anchors: counts && e.anchor ? { ...h.anchors, [e.anchor]: tally(h.anchors[e.anchor]) } : h.anchors,
  };
}

// ─── Hafıza yolu ────────────────────────────────────────────────────────────

/** Yürüyüşler arası gün: takılmadan yürünen yolun tekrarı ileri atılır. */
const PATH_INTERVALS = [1, 3, 7, 16, 35, 60];

/** Yol bir kez yüründü. `slips`: takılınan ayetler; yarısından çoğunda takılan ertesi gün yeniden yürür. */
export function walkPath(h: Habits, surah: number, slips: number[], stations: number, today: string = dayOf()): Habits {
  const last = h.paths[surah]?.interval ?? 0;
  const interval = !slips.length ? PATH_INTERVALS.find(days => days > last) ?? last : slips.length <= stations / 2 ? Math.max(1, Math.round(last / 2)) : 1;
  return { ...h, paths: { ...h.paths, [surah]: { due: addDays(today, interval), interval, slips } } };
}

// ─── Çapalar ────────────────────────────────────────────────────────────────

/** Hangi tür çapa ne kadar tutuyor? Yalnız yeterince sorulmuş türler, en iyi tutan önce. */
export function anchorRates(h: Habits): { group: AnchorGroup; rate: number; count: number }[] {
  return ANCHOR_GROUPS.map(group => { const [good, all] = h.anchors[group] ?? [0, 0]; return { group, rate: all ? good / all : 0, count: Math.round(all) }; })
    .filter(x => x.count >= 8).sort((a, b) => b.rate - a.rate);
}
/** Ötekilerden belirgin geride kalan çapa türü */
export function weakAnchor(h: Habits): { group: AnchorGroup; rate: number; best: { group: AnchorGroup; rate: number } } | null {
  const rates = anchorRates(h);
  const best = rates[0], worst = rates[rates.length - 1];
  return rates.length >= 2 && worst.rate < 0.75 && best.rate - worst.rate >= 0.12 ? { group: worst.group, rate: worst.rate, best } : null;
}

export type SessionLog = {
  startedAt: number;
  /** Ekran başında geçen dakika */
  minutes: number;
  /** Öğrenciye söylenen süre ve aynı bölümlerin ortalama öğrencideki süresi */
  planned: number;
  base: number;
  finished: boolean;
};
export function logSession(h: Habits, s: SessionLog): Habits {
  if (s.minutes < 0.5 && !s.finished) return h; // açıp hemen kapatmak ders sayılmaz
  const row: SessionRow = [Math.floor(s.startedAt / 60_000), Math.round(s.minutes * 10) / 10, Math.round(s.planned), s.finished ? 1 : 0, Math.round(s.base * 10) / 10];
  return { ...h, sessions: [...h.sessions, row].slice(-KEEP_SESSIONS) };
}

// ─── Profil ─────────────────────────────────────────────────────────────────

export type SkillState = {
  skill: Skill;
  count: number;
  /** Yakın cevapların ağırlıklı doğru oranı (0–1) */
  accuracy: number;
  trend: -1 | 0 | 1;
  level: "yeni" | "zayif" | "gelisiyor" | "guclu";
};

export type Profile = {
  /** Karar vermeye yetecek kadar cevap var mı? */
  ready: boolean;
  total: number;
  skills: SkillState[];
  weakest: SkillState | null;
  /** Bugün üzerinde çalışılacak beceri: zayıf olan, yoksa gelişmekte olanların en geridesi */
  focus: SkillState | null;
  strongest: SkillState | null;
  rising: SkillState | null;
  /** Son 14 günde çalışılan gün sayısı */
  activeDays: number;
  /** Bir soruya düşen ortalama süre, saniye (açıklamayı okumak dahil) */
  secondsPerAnswer: number;
  /** Ders hızı: 1 ortalama öğrenci, 0,7 dersleri daha çabuk bitiren */
  tempo: number;
  /** En çok çalışılan iki saatlik dilimin başı */
  usualHour: number | null;
  /** Çalışılan günlerde günlük ortalama dakika */
  averageMinutes: number | null;
  /** Başlanan derslerin ne kadarı bitiriliyor (0–1) */
  finishRate: number | null;
  /** Son çalışmadan beri geçen gün */
  gap: number | null;
  /** Tekrar günü gelen kelimelerde hatırlama oranı */
  recall: number | null;
  /** Tekrar aralığı çarpanı: unutan için kısa, rahat hatırlayan için uzun */
  memory: number;
  /** Yanlışların çoğu düşünmeden mi verilmiş? */
  hasty: boolean;
  /** Bir derste tanıtılacak yeni kelime sayısı */
  newWords: number;
  /** Hocanın önerdiği günlük süre */
  minutes: number;
};

const clamp = (x: number, low: number, high: number) => Math.min(high, Math.max(low, x));
const mean = (list: number[]) => list.reduce((a, b) => a + b, 0) / Math.max(1, list.length);

function skillState(rows: AnswerRow[], skill: Skill): SkillState {
  const own = rows.filter(r => r[1] === SKILLS.indexOf(skill)).slice(-40);
  // Az veride aşırı hüküm verilmesin diye %75'lik üç cevaplık bir başlangıç varsayımı eklenir
  let weight = 3, sum = 3 * 0.75;
  own.forEach((r, i) => { const w = 0.95 ** (own.length - 1 - i); weight += w; sum += w * r[2]; });
  const accuracy = sum / weight;
  const recent = own.slice(-10), before = own.slice(-20, -10);
  const change = before.length === 10 ? mean(recent.map(r => r[2])) - mean(before.map(r => r[2])) : 0;
  return {
    skill, count: own.length, accuracy,
    trend: change >= 0.15 ? 1 : change <= -0.15 ? -1 : 0,
    level: own.length < 6 ? "yeni" : accuracy < 0.65 ? "zayif" : accuracy < 0.85 ? "gelisiyor" : "guclu",
  };
}

function usualHour(rows: AnswerRow[]): number | null {
  const daysByHour = Array.from({ length: 24 }, () => new Set<string>());
  for (const r of rows) { const d = new Date(r[0] * 60_000); daysByHour[d.getHours()].add(dayOf(d)); }
  const window = daysByHour.map((set, h) => new Set([...set, ...daysByHour[(h + 1) % 24]]).size);
  const best = Math.max(...window);
  return best >= 3 ? window.indexOf(best) : null;
}

/** startMinutes: yeterli ders kaydı birikene kadar kullanılacak günlük süre */
export function profileOf(h: Habits, now: Date = new Date(), startMinutes = 15): Profile {
  const today = dayOf(now);
  const skills = SKILLS.map(s => skillState(h.answers, s));
  const judged = skills.filter(s => s.level !== "yeni").sort((a, b) => a.accuracy - b.accuracy);
  const total = h.answers.length;
  const ready = total >= 30;

  const activeDays = Array.from({ length: 14 }, (_, i) => addDays(today, -i)).filter(day => h.days[day]?.[0] >= 3).length;
  const last = h.answers.length ? dayOf(h.answers[h.answers.length - 1][0] * 60_000) : null;
  const sessions = h.sessions.slice(-8);
  const perDay = new Map<string, number>();
  for (const s of h.sessions) {
    const day = dayOf(s[0] * 60_000);
    if (daysBetween(day, today) <= 21) perDay.set(day, (perDay.get(day) ?? 0) + s[1]);
  }
  const averageMinutes = perDay.size >= 3 ? mean([...perDay.values()].slice(-7)) : null;
  const finishRate = sessions.length >= 3 ? mean(sessions.map(s => s[3])) : null;
  const times = h.answers.slice(-60).map(r => r[3] / 10);
  const secondsPerAnswer = clamp(times.length >= 10 ? mean(times) + 4 : 10, 7, 20);
  const recall = h.recall[1] >= 10 ? h.recall[0] / h.recall[1] : null;
  const memory = recall === null ? 1 : Math.round(clamp(1 + (recall - 0.87) * 2.5, 0.6, 1.3) * 20) / 20;

  const wrong = h.answers.slice(-60).filter(r => !r[2]);
  const hasty = wrong.length >= 6 && wrong.filter(r => r[3] < 25).length / wrong.length > 0.5;

  const words = skills.find(s => s.skill === "anlam")!;
  const ease = words.count < 6 ? 0.8 : words.accuracy;
  const newWords = (recall !== null && recall < 0.7) || ease < 0.65 ? 4 : ease >= 0.9 && (recall === null || recall >= 0.85) ? 9 : 6;

  // Ders hızı: bölümlerin olağan süresine göre gerçekte ne kadar sürdüğü
  const whole = sessions.filter(s => s[3] && s[4] > 0);
  const tempo = whole.length >= 2 ? clamp(whole.reduce((n, s) => n + s[1], 0) / whole.reduce((n, s) => n + s[4], 0), 0.5, 1.6) : 1;

  // Süre: bitirebildiği kadar. Düzenli bitiren için yavaşça artar (en çok 30), yarım bırakan için kısalır.
  const told = whole.length ? mean(whole.map(s => s[2])) : startMinutes;
  const regular = finishRate !== null && finishRate >= 0.9 && activeDays >= 10;
  const pace = finishRate === null ? startMinutes
    : finishRate < 0.5 ? Math.min(averageMinutes ?? startMinutes * 0.7, startMinutes) * 0.8
    : finishRate < 0.8 ? averageMinutes ?? startMinutes
    : regular && told < 30 ? told + 3 : told;
  return {
    ready, total, skills, activeDays, averageMinutes, secondsPerAnswer, tempo, finishRate, recall, memory, hasty, newWords,
    weakest: judged.find(s => s.level === "zayif") ?? null,
    focus: judged.find(s => s.level === "zayif" || s.level === "gelisiyor") ?? null,
    strongest: judged.length ? [...judged].reverse().find(s => s.level === "guclu") ?? null : null,
    rising: judged.find(s => s.trend === 1) ?? null,
    usualHour: usualHour(h.answers),
    gap: last ? daysBetween(last, today) : null,
    minutes: clamp(Math.round(pace / 5) * 5, 10, 60),
  };
}

/** En çok karıştırılan çiftler: en az iki kez, son 30 gün içinde */
export function topConfusions(h: Habits, limit = 3, now: Date = new Date()): Confusion[] {
  return Object.values(h.confusions)
    .filter(c => c.count >= 2 && daysBetween(dayOf(c.last), dayOf(now)) <= 30)
    .sort((a, b) => b.count - a.count || b.last.localeCompare(a.last))
    .slice(0, limit);
}
