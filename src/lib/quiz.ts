// Kelime soruları: tek doğru cevap kalacak biçimde, aynı türden seçeneklerle.
import type { Word } from "@/data/types";
import { orderedWords, wordLevel } from "@/lib/learning";
import { foldTurkish } from "@/lib/search";

export type QuizMode = "meaning" | "reverse" | "listen" | "root" | "kind";

export type Question = {
  word: Word;
  mode: QuizMode;
  prompt: string;
  /** Ekranda gösterilen soru; dinleme sorusunda boştur. */
  question: string;
  questionArabic: boolean;
  options: string[];
  optionsArabic: boolean;
  answer: string;
};

export function shuffle<T>(list: readonly T[]): T[] {
  const copy = [...list];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}
export const unique = <T,>(list: readonly T[]): T[] => [...new Set(list)];

/** "o (eril) / şu" → ["o", "su"]: aynı anlama gelen iki seçenek yan yana gelmesin diye karşılaştırılır. */
function meaningParts(meaning: string): string[] {
  return meaning
    .replace(/\([^)]*\)/g, " ")
    .split(/[/,;]/)
    .map(part => foldTurkish(part).replace(/\s+/g, " ").trim())
    .filter(Boolean);
}
/** İki Türkçe karşılığın ortak bir anlamı var mı? */
export function clash(a: string, b: string): boolean {
  const other = new Set(meaningParts(b));
  return meaningParts(a).some(part => other.has(part));
}
const partsOf = new Map<number, string[]>();
function partsFor(word: Word): string[] {
  let parts = partsOf.get(word.id);
  if (!parts) partsOf.set(word.id, (parts = meaningParts(word.turkish_meaning)));
  return parts;
}
export function sharesMeaning(a: Word, b: Word): boolean {
  const other = new Set(partsFor(b));
  return partsFor(a).some(part => other.has(part));
}

/** Benzer türden ve yakın kademeden, anlamı çakışmayan yanlış seçenekler. */
export function distractorWords(word: Word, count: number): Word[] {
  const level = wordLevel(word.id);
  const usable = shuffle(orderedWords.filter(w => w.id !== word.id && !sharesMeaning(w, word)));
  const rate = (w: Word) =>
    (w.part_of_speech === word.part_of_speech ? 0 : 4) + Math.abs(wordLevel(w.id) - level);
  const sorted = usable.sort((a, b) => rate(a) - rate(b));
  const picked: Word[] = [];
  for (const candidate of sorted) {
    if (picked.length === count) break;
    if (picked.some(p => sharesMeaning(p, candidate))) continue;
    picked.push(candidate);
  }
  return picked;
}

const rootKey = (root: string) => root.split("-");
function distractorRoots(root: string, count: number): string[] {
  const letters = rootKey(root);
  const roots = unique(orderedWords.map(w => w.root).filter((r): r is string => !!r && r !== root));
  const common = (other: string) => rootKey(other).filter((letter, i) => letters[i] === letter).length;
  return shuffle(roots).sort((a, b) => common(b) - common(a)).slice(0, count);
}

/** Kelimeden istenen türde soru üretir; o tür bu kelimeye uygun değilse null döner. */
export function buildQuestion(word: Word, mode: QuizMode): Question | null {
  if (mode === "root") {
    if (!word.root) return null;
    return {
      word, mode, prompt: "Bu kelimenin kökü hangisi?", question: word.arabic, questionArabic: true,
      options: shuffle([word.root, ...distractorRoots(word.root, 3)]), optionsArabic: true, answer: word.root,
    };
  }
  if (mode === "kind") {
    const kinds = shuffle(unique(orderedWords.map(w => w.part_of_speech)).filter(k => k !== word.part_of_speech)).slice(0, 3);
    return {
      word, mode, prompt: "Bu kelimenin türü ne?", question: word.arabic, questionArabic: true,
      options: shuffle([word.part_of_speech, ...kinds]), optionsArabic: false, answer: word.part_of_speech,
    };
  }
  const others = distractorWords(word, 3);
  if (mode === "reverse") {
    return {
      word, mode, prompt: "Arapçası hangisi?", question: word.turkish_meaning, questionArabic: false,
      options: shuffle([word, ...others]).map(w => w.arabic), optionsArabic: true, answer: word.arabic,
    };
  }
  return {
    word, mode, prompt: mode === "listen" ? "Dinle: bu kelime ne demek?" : "Anlamı ne?",
    question: mode === "listen" ? "" : word.arabic, questionArabic: true,
    options: shuffle([word, ...others]).map(w => w.turkish_meaning), optionsArabic: false, answer: word.turkish_meaning,
  };
}
