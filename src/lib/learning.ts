// Kelime ilerlemesi: aralıklı tekrar, kapsam hesabı, günlük seri.
import type { Answer, ProgressMap, StreakData, Word, WordLevel, WordProgress } from "@/data/types";
import { words } from "@/data/words";
import { QURAN_STEMS, WORD_COUNTS, WORD_LESSONS } from "@/data/generated/vocabStats";
import { addDays, dayOf, daysBetween, startOfDayIso } from "@/lib/day";

export const STORAGE_KEY = "ayet-hafizasi-clean-v1";
export const STREAK_KEY = "ayet-streak-v1";

// ─── Kelime sırası ve kademeler ─────────────────────────────────────────────

export const wordById: ReadonlyMap<number, Word> = new Map(words.map(w => [w.id, w]));

/** Bütün kelimeler, öğrenme sırasıyla. */
export const WORD_ORDER: readonly number[] = WORD_LESSONS.flatMap(l => l.words);
export const orderedWords: readonly Word[] = WORD_ORDER.map(id => wordById.get(id)).filter((w): w is Word => !!w);

const levelOf = new Map<number, WordLevel>(WORD_LESSONS.flatMap(l => l.words.map(id => [id, l.level] as [number, WordLevel])));
export const wordLevel = (id: number): WordLevel => levelOf.get(id) ?? 4;
/** Kur'an'daki toplam geçiş sayısı (bitişik yazılanlar dahil). */
export const wordCount = (id: number): number => WORD_COUNTS[id]?.[1] ?? 0;

export const LEVELS: { level: WordLevel; title: string; text: string }[] = [
  { level: 1, title: "Namaz sureleri", text: "Fâtiha ve 11 kısa surenin kelimeleri. Her gün okuduğunu anlamaya buradan başlarsın." },
  { level: 2, title: "En sık kelimeler", text: "Kur'an'ın hemen her sayfasında karşına çıkan kelimeler." },
  { level: 3, title: "Kıssa ve hüküm", text: "Kıssalarda ve hüküm ayetlerinde sık geçen kelimeler." },
  { level: 4, title: "Derinleşme", text: "Daha seyrek geçen kelimeler. Bundan sonrası karttan çok okuyarak gelişir." },
];
export const wordsOfLevel = (level: WordLevel): Word[] => orderedWords.filter(w => wordLevel(w.id) === level);

// ─── Aralıklı tekrar ────────────────────────────────────────────────────────

export function emptyProgress(): WordProgress {
  return {
    known: false, hard: false,
    correctCount: 0, hardCount: 0, wrongCount: 0,
    lastAnswer: null, lastStudiedAt: null, nextReviewAt: null,
    interval: 0, easeFactor: 2.5, repetitions: 0, goodDays: 0,
  };
}

/** Bir kelimenin "öğrenildi" sayılması için doğru bilinmesi gereken ayrı gün sayısı. */
export const DAYS_TO_KNOW = 2;
const MAX_INTERVAL = 180;

/**
 * Cevabı işler. Aralık günde en çok bir kez uzar: aynı gün üst üste doğru cevap
 * kısa süreli hafızayı ölçer, kelimeyi "öğrenildi" yapmaz.
 * `memory`: öğrencinin tekrarlardaki hatırlama oranından gelen çarpan (unutan için 1'den küçük).
 */
export function updateProgress(old: WordProgress, answer: Answer, now: Date = new Date(), memory = 1): WordProgress {
  const today = dayOf(now);
  const next: WordProgress = { ...old, goodDays: old.goodDays ?? 0, lastAnswer: answer, lastStudiedAt: now.toISOString() };

  if (answer === "known") {
    next.correctCount += 1;
    if (old.lastGoodDay === today) return next;
    next.goodDays = (old.goodDays ?? 0) + 1;
    next.lastGoodDay = today;
    next.repetitions = old.repetitions + 1;
    next.interval = next.repetitions === 1 ? 1 : next.repetitions === 2 ? Math.max(2, Math.round(3 * memory))
      : Math.min(MAX_INTERVAL, Math.max(old.interval + 1, Math.round(Math.max(3, old.interval) * old.easeFactor * memory)));
    next.easeFactor = Math.min(2.8, old.easeFactor + 0.05);
    next.hard = false;
  } else if (answer === "hard") {
    next.hardCount += 1;
    next.interval = Math.max(1, Math.round(old.interval / 2));
    next.easeFactor = Math.max(1.3, old.easeFactor - 0.15);
    next.hard = true;
  } else {
    next.wrongCount += 1;
    next.interval = 1;
    next.repetitions = 0;
    next.goodDays = 0;
    next.lastGoodDay = undefined;
    next.easeFactor = Math.max(1.3, old.easeFactor - 0.2);
    next.hard = true;
  }
  next.known = (next.goodDays ?? 0) >= DAYS_TO_KNOW;
  next.nextReviewAt = startOfDayIso(addDays(today, next.interval));
  return next;
}

export type WordStatus = "yeni" | "ogreniliyor" | "ogrenildi";
export function wordStatus(p: WordProgress | undefined): WordStatus {
  if (!p || !p.lastStudiedAt) return "yeni";
  return p.known ? "ogrenildi" : "ogreniliyor";
}
export const isStudied = (p: WordProgress | undefined): boolean => wordStatus(p) !== "yeni";

export function isDue(p: WordProgress | undefined, today: string = dayOf()): boolean {
  return !!p?.nextReviewAt && dayOf(p.nextReviewAt) <= today;
}

/** Bugün tekrar edilecek kelimeler: en gecikmiş ve en çok yanlış yapılan önce. */
export function dueWords(progress: ProgressMap, today: string = dayOf()): Word[] {
  return orderedWords
    .filter(w => isDue(progress[w.id], today))
    .sort((a, b) => {
      const pa = progress[a.id], pb = progress[b.id];
      return dayOf(pa.nextReviewAt!).localeCompare(dayOf(pb.nextReviewAt!)) || pb.wrongCount - pa.wrongCount;
    });
}

/** Önümüzdeki günlerde tekrarı gelecek kelime sayıları (0. eleman bugün, gecikenler dahil). */
export function reviewForecast(progress: ProgressMap, days = 7, today: string = dayOf()): number[] {
  const out = Array.from({ length: days }, () => 0);
  for (const w of orderedWords) {
    const at = progress[w.id]?.nextReviewAt;
    if (!at) continue;
    const distance = Math.max(0, daysBetween(today, dayOf(at)));
    if (distance < days) out[distance] += 1;
  }
  return out;
}

export function reviewLabel(p: WordProgress | undefined, today: string = dayOf()): string {
  if (!p?.nextReviewAt) return "Henüz çalışılmadı";
  const distance = daysBetween(today, dayOf(p.nextReviewAt));
  if (distance <= 0) return "Tekrar zamanı geldi";
  return distance === 1 ? "Tekrar: yarın" : `Tekrar: ${distance} gün sonra`;
}

// ─── Kur'an'ı anlama oranı ──────────────────────────────────────────────────

/**
 * Verilen kelimelerin Kur'an metnindeki payı (0–1). Kur'an'daki 77.838 kelime
 * gövdesi içinde kaç tanesinin bu kelimelere ait olduğunu sayar; tahmin değildir.
 */
export function coverageOf(ids: Iterable<number>): number {
  let covered = 0;
  for (const id of ids) covered += WORD_COUNTS[id]?.[0] ?? 0;
  return covered / QURAN_STEMS;
}

export const knownIds = (progress: ProgressMap): number[] => WORD_ORDER.filter(id => progress[id]?.known);
export const studiedIds = (progress: ProgressMap): number[] => WORD_ORDER.filter(id => isStudied(progress[id]));

/** Yüzde yazımı: %7,9 · %41 */
export function percent(share: number): string {
  const value = share * 100;
  return `%${value > 0 && value < 10 ? value.toFixed(1).replace(".", ",").replace(/,0$/, "") : Math.round(value)}`;
}

/** Sıradaki kelimeler öğrenilince ulaşılacak oran: dürüst ve yakın bir hedef. */
export function nextGoal(progress: ProgressMap, step = 20): { words: number; share: number } | null {
  const known = knownIds(progress);
  const upcoming = WORD_ORDER.filter(id => !progress[id]?.known).slice(0, step);
  if (!upcoming.length) return null;
  return { words: upcoming.length, share: coverageOf([...known, ...upcoming]) };
}

export function levelProgress(progress: ProgressMap) {
  let before: number[] = [];
  return LEVELS.map(info => {
    const ids = wordsOfLevel(info.level).map(w => w.id);
    const known = ids.filter(id => progress[id]?.known).length;
    const studied = ids.filter(id => isStudied(progress[id])).length;
    before = [...before, ...ids];
    return { ...info, total: ids.length, known, studied, share: coverageOf(before) };
  });
}

// ─── Günlük seri ────────────────────────────────────────────────────────────

export const emptyStreak = (): StreakData => ({ currentStreak: 0, longestStreak: 0, lastStudyDate: null, todayCount: 0 });

/** Kayıtlı seriyi bugüne göre düzeltir: gün değiştiyse sayaç sıfırlanır, gün atlandıysa seri biter. */
export function refreshStreak(streak: StreakData, today: string = dayOf()): StreakData {
  const last = streak.lastStudyDate;
  if (last === today) return streak;
  const alive = !!last && daysBetween(last, today) === 1;
  return { ...streak, currentStreak: alive ? streak.currentStreak : 0, todayCount: 0 };
}

/** Bir çalışmayı (cevap, ders veya alıştırma) güne yazar. */
export function touchStreak(streak: StreakData, amount = 1, today: string = dayOf()): StreakData {
  const fresh = refreshStreak(streak, today);
  const currentStreak = fresh.lastStudyDate === today ? Math.max(1, fresh.currentStreak) : fresh.currentStreak + 1;
  return {
    currentStreak,
    longestStreak: Math.max(currentStreak, fresh.longestStreak),
    lastStudyDate: today,
    todayCount: fresh.todayCount + amount,
  };
}
