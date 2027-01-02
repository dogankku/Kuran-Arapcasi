// Kelime soruları: tek doğru cevap kalacak biçimde, aynı türden seçeneklerle.
import type { Word } from "@/data/types";
import { EXAMPLE_SPOTS } from "@/data/generated/exampleSpots";
import { anchorOf, maskScene } from "@/lib/anchors";
import { orderedWords, wordLevel } from "@/lib/learning";
import { foldArabic, foldTurkish } from "@/lib/search";

export type QuizMode = "meaning" | "reverse" | "listen" | "root" | "kind" | "cloze" | "read" | "picture" | "anchor";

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
  /** Seçenek → hangi kelimeye ait olduğu */
  owners: Record<string, number>;
  /** Boşluk doldurmada ayetin Türkçesi ve boş bırakılan kelimenin sırası; çapa sorularında anlamı gizlenmiş sahne */
  hint?: string;
  blank?: number;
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

const exampleTokens = (word: Word) => word.example_arabic.trim().split(/\s+/);

/** Ayetteki boşluğa gelebilecek yanlış seçenekler: anlamı ayetin Türkçesinde geçen kelime seçenek olmaz. */
function clozeQuestion(word: Word): Question | null {
  const blank = EXAMPLE_SPOTS[word.id];
  if (blank === undefined) return null;
  const tokens = exampleTokens(word);
  const answer = tokens[blank];
  const translation = ` ${foldTurkish(word.example_turkish)}`;
  const used = new Set(tokens.map(foldArabic));
  const picked: { token: string; id: number }[] = [];
  for (const other of distractorWords(word, 24)) {
    const spot = EXAMPLE_SPOTS[other.id];
    if (spot === undefined) continue;
    const token = exampleTokens(other)[spot];
    if (used.has(foldArabic(token)) || partsFor(other).some(part => translation.includes(` ${part.slice(0, 5)}`))) continue;
    used.add(foldArabic(token));
    picked.push({ token, id: other.id });
    if (picked.length === 3) break;
  }
  if (picked.length < 3) return null;
  return {
    word, mode: "cloze", prompt: "Boşluğa hangi kelime gelir?", question: word.example_arabic, questionArabic: true,
    hint: word.example_turkish, blank,
    options: shuffle([answer, ...picked.map(p => p.token)]), optionsArabic: true, answer,
    owners: { [answer]: word.id, ...Object.fromEntries(picked.map(p => [p.token, p.id])) },
  };
}

/** İki okunuş arasındaki harf farkı */
function distance(a: string, b: string): number {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) next[j] = Math.min(next[j - 1] + 1, row[j] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    row = next;
  }
  return row[b.length];
}
function readQuestion(word: Word): Question {
  const others = shuffle(orderedWords.filter(w => w.id !== word.id && w.transliteration !== word.transliteration))
    .sort((a, b) => distance(a.transliteration, word.transliteration) - distance(b.transliteration, word.transliteration));
  const picked: Word[] = [];
  for (const w of others) {
    if (picked.length === 3) break;
    if (!picked.some(p => p.transliteration === w.transliteration)) picked.push(w);
  }
  return {
    word, mode: "read", prompt: "Nasıl okunur?", question: word.arabic, questionArabic: true,
    options: shuffle([word, ...picked]).map(w => w.transliteration), optionsArabic: false, answer: word.transliteration, owners: {},
  };
}

/** Kelimeden istenen türde soru üretir; o tür bu kelimeye uygun değilse null döner. */
export function buildQuestion(word: Word, mode: QuizMode): Question | null {
  if (mode === "cloze") return clozeQuestion(word);
  if (mode === "read") return readQuestion(word);
  if (mode === "picture" || mode === "anchor") return anchorQuestion(word, mode);
  if (mode === "root") {
    if (!word.root) return null;
    return {
      word, mode, prompt: "Bu kelimenin kökü hangisi?", question: word.arabic, questionArabic: true,
      options: shuffle([word.root, ...distractorRoots(word.root, 3)]), optionsArabic: true, answer: word.root, owners: {},
    };
  }
  if (mode === "kind") {
    const kinds = shuffle(unique(orderedWords.map(w => w.part_of_speech)).filter(k => k !== word.part_of_speech)).slice(0, 3);
    return {
      word, mode, prompt: "Bu kelimenin türü ne?", question: word.arabic, questionArabic: true,
      options: shuffle([word.part_of_speech, ...kinds]), optionsArabic: false, answer: word.part_of_speech, owners: {},
    };
  }
  return choiceQuestion(word, distractorWords(word, 3), mode);
}

/** Çapadan kelimeye: kartın resmi ya da anahtar sözü ile anlamı gizlenmiş sahne verilir, Arapçası istenir. */
function anchorQuestion(word: Word, mode: "picture" | "anchor"): Question {
  const { key, scene } = anchorOf(word.id);
  const all = [word, ...distractorWords(word, 3)];
  return {
    word, mode, prompt: mode === "picture" ? "Bu resim hangi kelimenin kartında?" : "Bu hafıza çapası hangi kelimenin?",
    question: mode === "anchor" ? key : "", questionArabic: false, hint: maskScene(scene),
    options: shuffle(all).map(w => w.arabic), optionsArabic: true, answer: word.arabic,
    owners: Object.fromEntries(all.map(w => [w.arabic, w.id])),
  };
}

/** Anlam, Arapça ya da dinleme sorusu; yanlış seçenekler dışarıdan verilir (karıştırılan kelimeyi yan yana sormak için). */
export function choiceQuestion(word: Word, others: Word[], mode: "meaning" | "reverse" | "listen"): Question {
  const owners = (label: (w: Word) => string) => Object.fromEntries([word, ...others].map(w => [label(w), w.id]));
  if (mode === "reverse") {
    return {
      word, mode, prompt: "Arapçası hangisi?", question: word.turkish_meaning, questionArabic: false,
      options: shuffle([word, ...others]).map(w => w.arabic), optionsArabic: true, answer: word.arabic, owners: owners(w => w.arabic),
    };
  }
  return {
    word, mode, prompt: mode === "listen" ? "Dinle: bu kelime ne demek?" : "Anlamı ne?",
    question: mode === "listen" ? "" : word.arabic, questionArabic: true,
    options: shuffle([word, ...others]).map(w => w.turkish_meaning), optionsArabic: false, answer: word.turkish_meaning, owners: owners(w => w.turkish_meaning),
  };
}
