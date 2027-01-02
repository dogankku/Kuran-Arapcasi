// Kayıtlar cihazın hafızasında (localStorage) durur. Bu dosya okuma, eski sürümden aktarma ve yedekleme içindir.
import type { ProgressMap, StreakData, WordProgress } from "@/data/types";
import { MERGED_WORDS } from "@/data/words";
import { WORD_LESSONS } from "@/data/generated/vocabStats";
import { DAYS_TO_KNOW, STORAGE_KEY, STREAK_KEY, emptyProgress, emptyStreak, isStudied, refreshStreak, wordById } from "@/lib/learning";
import { TUTOR_STORAGE_KEY, normalizeTutor, type TutorState } from "@/lib/tutor";
import { HABITS_KEY, normalizeHabits, type Habits } from "@/lib/habits";
import { OWN_LIMIT, type OwnAnchors } from "@/lib/anchors";

export type Snapshot = { progress: ProgressMap; streak: StreakData; tutor: TutorState; name: string; habits: Habits; /** Öğrencinin kendi yazdığı hafıza çapaları */ anchors: OwnAnchors };
type Raw = { progress: unknown; streak: unknown; tutor: unknown; name: unknown; habits?: unknown; anchors?: unknown };

const NAME_KEY = "ayet-ad-v1";
const ANCHORS_KEY = "ayet-capa-v1";
const SCHEMA_KEY = "ayet-surum";
const OLD_COPY_KEY = "ayet-eski-kayit";
const BACKUP_KEY = "ayet-yedek-tarihi";
/** Kayıt biçiminin sürümü. 2: birleşen kelimeler, ayrı gün sayacı, yeni kelime dersleri. */
const SCHEMA = 2;
/** Başka sekmede değişince yeniden okunacak kayıtlar */
export const WATCHED_KEYS = [STORAGE_KEY, STREAK_KEY, TUTOR_STORAGE_KEY, NAME_KEY, HABITS_KEY, ANCHORS_KEY];

const read = (key: string): string | null => { try { return localStorage.getItem(key); } catch { return null; } };
const write = (key: string, value: string): boolean => { try { localStorage.setItem(key, value); return true; } catch { return false; } };
const parse = (text: string | null): unknown => { try { return text ? JSON.parse(text) : null; } catch { return null; } };
const isRecord = (x: unknown): x is Record<string, unknown> => !!x && typeof x === "object" && !Array.isArray(x);
const count = (x: unknown): number => (typeof x === "number" && Number.isFinite(x) && x >= 0 ? x : 0);
const date = (x: unknown): string | null => (typeof x === "string" && !Number.isNaN(Date.parse(x)) ? x : null);

function cleanProgress(raw: unknown): ProgressMap {
  const out: ProgressMap = {};
  if (!isRecord(raw)) return out;
  for (const [key, value] of Object.entries(raw)) {
    const id = Number(key);
    if (!Number.isInteger(id) || !isRecord(value)) continue;
    const p = value as Partial<WordProgress>;
    const correctCount = count(p.correctCount);
    const known = p.known === true;
    out[id] = {
      ...emptyProgress(),
      known,
      hard: p.hard === true,
      correctCount,
      hardCount: count(p.hardCount),
      wrongCount: count(p.wrongCount),
      lastAnswer: p.lastAnswer === "known" || p.lastAnswer === "hard" || p.lastAnswer === "wrong" ? p.lastAnswer : null,
      lastStudiedAt: date(p.lastStudiedAt),
      nextReviewAt: date(p.nextReviewAt),
      interval: count(p.interval),
      easeFactor: count(p.easeFactor) >= 1.3 ? count(p.easeFactor) : 2.5,
      repetitions: count(p.repetitions),
      goodDays: typeof p.goodDays === "number" ? count(p.goodDays) : known ? DAYS_TO_KNOW : correctCount > 0 ? 1 : 0,
      lastGoodDay: typeof p.lastGoodDay === "string" ? p.lastGoodDay : undefined,
    };
  }
  return out;
}

function cleanAnchors(raw: unknown): OwnAnchors {
  const out: OwnAnchors = {};
  if (!isRecord(raw)) return out;
  for (const [key, text] of Object.entries(raw)) if (wordById.has(Number(key)) && typeof text === "string" && text.trim()) out[Number(key)] = text.trim().slice(0, OWN_LIMIT);
  return out;
}

/** Aynı kelimenin iki eski kaydını tek kayda toplar: daha ileri olanın takvimi korunur. */
function mergeProgress(a: WordProgress | undefined, b: WordProgress): WordProgress {
  if (!a) return b;
  const better = Number(b.known) - Number(a.known) || b.correctCount - a.correctCount;
  const [main, other] = better > 0 ? [b, a] : [a, b];
  return {
    ...main,
    correctCount: main.correctCount + other.correctCount,
    hardCount: main.hardCount + other.hardCount,
    wrongCount: main.wrongCount + other.wrongCount,
  };
}

function migrateProgress(old: ProgressMap): ProgressMap {
  const out: ProgressMap = {};
  for (const [key, value] of Object.entries(old)) {
    const id = MERGED_WORDS[Number(key)] ?? Number(key);
    if (wordById.has(id)) out[id] = mergeProgress(out[id], value);
  }
  return out;
}

function migrateTutor(old: TutorState, progress: ProgressMap): TutorState {
  // Eski kelime dersleri (w:1, w:2…) başka kelimelerden oluşuyordu; bitenler kelimelerin kendisinden bulunur.
  const keep = <T,>(table: Record<string, T>) => Object.fromEntries(Object.entries(table).filter(([id]) => !id.startsWith("w:"))) as Record<string, T>;
  const done = keep(old.done);
  WORD_LESSONS.forEach((lesson, i) => {
    if (lesson.words.every(id => isStudied(progress[id]))) done[`k:${i + 1}`] = { score: 1, at: new Date().toISOString() };
  });
  const mistakes: TutorState["mistakes"] = {};
  for (const [key, mistake] of Object.entries(old.mistakes)) {
    const [type, id] = key.split(":");
    if (type === "word") {
      const target = MERGED_WORDS[Number(id)] ?? Number(id);
      const word = wordById.get(target);
      if (!word) continue;
      const next = `word:${target}`;
      mistakes[next] = { ...mistake, key: next, label: `${word.arabic} — ${word.turkish_meaning}`, count: mistake.count + (mistakes[next]?.count ?? 0) };
    } else mistakes[key] = mistake;
  }
  return { ...old, done, mistakes, review: keep(old.review) };
}

function cleanStreak(raw: unknown): StreakData {
  if (!isRecord(raw)) return emptyStreak();
  const day = typeof raw.lastStudyDate === "string" && /^\d{4}-\d{2}-\d{2}$/.test(raw.lastStudyDate) ? raw.lastStudyDate : null;
  return { currentStreak: count(raw.currentStreak), longestStreak: count(raw.longestStreak), lastStudyDate: day, todayCount: count(raw.todayCount) };
}

function toSnapshot(raw: Raw, schema: number): Snapshot {
  const clean = cleanProgress(raw.progress);
  const progress = migrateProgress(clean);
  const tutor = normalizeTutor(raw.tutor);
  return {
    progress,
    tutor: schema < SCHEMA ? migrateTutor(tutor, progress) : tutor,
    streak: refreshStreak(cleanStreak(raw.streak)),
    name: typeof raw.name === "string" ? raw.name.slice(0, 40) : "",
    habits: normalizeHabits(raw.habits),
    anchors: cleanAnchors(raw.anchors),
  };
}

export function loadSnapshot(): Snapshot {
  const raw = { progress: read(STORAGE_KEY), streak: read(STREAK_KEY), tutor: read(TUTOR_STORAGE_KEY) };
  const schema = Number(read(SCHEMA_KEY)) || (raw.progress || raw.tutor ? 1 : SCHEMA);
  if (schema < SCHEMA && !read(OLD_COPY_KEY)) write(OLD_COPY_KEY, JSON.stringify(raw)); // eski kayıt bir kez saklanır
  return toSnapshot({
    progress: parse(raw.progress), streak: parse(raw.streak), tutor: parse(raw.tutor), name: read(NAME_KEY) ?? "", habits: parse(read(HABITS_KEY)), anchors: parse(read(ANCHORS_KEY)),
  }, schema);
}

/** Kaydedemezse (depolama dolu ya da kapalı) false döner; arayüz bunu kullanıcıya söyler. */
export function saveSnapshot(s: Snapshot): boolean {
  return [
    write(STORAGE_KEY, JSON.stringify(s.progress)),
    write(STREAK_KEY, JSON.stringify(s.streak)),
    write(TUTOR_STORAGE_KEY, JSON.stringify(s.tutor)),
    write(NAME_KEY, s.name),
    write(HABITS_KEY, JSON.stringify(s.habits)),
    write(ANCHORS_KEY, JSON.stringify(s.anchors)),
    write(SCHEMA_KEY, String(SCHEMA)),
  ].every(Boolean);
}

/** Başka bir kaynaktan (bulut) gelen ham kaydı temizler. */
export const readSnapshot = (raw: Raw): Snapshot => toSnapshot(raw, 1);

/** İki cihazın kaydını birleştirir: her kelimede son çalışılan kayıt, derslerde ikisinin toplamı geçerlidir. */
export function mergeSnapshots(a: Snapshot, b: Snapshot): Snapshot {
  const progress = { ...a.progress };
  for (const [key, theirs] of Object.entries(b.progress)) {
    const ours = progress[Number(key)];
    if (!ours || (theirs.lastStudiedAt ?? "") > (ours.lastStudiedAt ?? "")) progress[Number(key)] = theirs;
  }
  const newer = (b.tutor.lastSessionAt ?? "") > (a.tutor.lastSessionAt ?? "") ? b : a;
  const streak = (b.streak.lastStudyDate ?? "") > (a.streak.lastStudyDate ?? "") ? b.streak : a.streak;
  return {
    progress,
    streak: { ...streak, longestStreak: Math.max(a.streak.longestStreak, b.streak.longestStreak) },
    tutor: { ...newer.tutor, placementDone: a.tutor.placementDone || b.tutor.placementDone, done: { ...a.tutor.done, ...b.tutor.done } },
    name: a.name || b.name,
    habits: mergeHabits(a.habits, b.habits),
    anchors: { ...b.anchors, ...a.anchors },
  };
}

/** Son cevabı daha yeni olan cihazın alışkanlık kaydı geçerlidir; amaç, okunan ayetler ve hafıza yolları korunur. */
function mergeHabits(a: Habits, b: Habits): Habits {
  const last = (h: Habits) => h.answers[h.answers.length - 1]?.[0] ?? 0;
  const [main, other] = last(b) > last(a) ? [b, a] : [a, b];
  return { ...main, goal: main.goal ?? other.goal, passages: { ...other.passages, ...main.passages }, paths: { ...other.paths, ...main.paths } };
}

// ─── Yedek dosyası ──────────────────────────────────────────────────────────

const APP_ID = "ayet-hafizasi";

export function backupFile(s: Snapshot, now: Date = new Date()): File {
  const body = { uygulama: APP_ID, surum: SCHEMA, tarih: now.toISOString(), ...s };
  const day = now.toLocaleDateString("sv-SE");
  return new File([JSON.stringify(body, null, 1)], `ayet-hafizasi-yedek-${day}.json`, { type: "application/json" });
}

export function readBackup(text: string): { snapshot: Snapshot; date: string | null } {
  const data = parse(text);
  if (!isRecord(data) || data.uygulama !== APP_ID || !isRecord(data.progress)) throw new Error("Bu dosya bir Ayet Hafızası yedeği değil.");
  return {
    snapshot: toSnapshot({ progress: data.progress, streak: data.streak, tutor: data.tutor, name: data.name, habits: data.habits, anchors: data.anchors }, Number(data.surum) || SCHEMA),
    date: date(data.tarih),
  };
}

export const lastBackupAt = (): string | null => date(read(BACKUP_KEY));
export const markBackup = (): void => { write(BACKUP_KEY, new Date().toISOString()); };
