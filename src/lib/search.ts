// Harekesiz Arapça, Türkçe büyük/küçük harf ve okunuş işaretlerinden etkilenmeyen kelime araması.
import type { Word } from "@/data/types";
import { orderedWords, wordCount } from "@/lib/learning";

/** Harekeleri atar, elif/hemze/ye/te biçimlerini birleştirir. */
export function foldArabic(text: string): string {
  return text
    .normalize("NFC")
    .replace(/[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\u0640]/g, "")
    .replace(/[أإآٱ]/g, "ا")
    .replace(/[ىئ]/g, "ي")
    .replace(/ؤ/g, "و")
    .replace(/ة/g, "ه")
    .replace(/[^\u0621-\u064A]/g, "");
}

/** Türkçe metni aramaya hazırlar: "İLİM", "ilim" ve "ılım" aynı sayılır; â/î/û, ünlem ve kesme atılır. */
export function foldTurkish(text: string): string {
  return text
    .toLocaleLowerCase("tr-TR")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/ı/g, "i")
    .replace(/[^a-z0-9 ]/g, "");
}

type Entry = { word: Word; arabic: string[]; root: string; sound: string; meaning: string[] };
let index: Entry[] | null = null;
function entries(): Entry[] {
  index ??= orderedWords.map(word => ({
    word,
    arabic: [word.arabic, word.muzari, word.plural].filter((x): x is string => !!x).map(foldArabic),
    root: foldArabic(word.root ?? ""),
    sound: foldTurkish(word.transliteration).replace(/ /g, ""),
    meaning: word.turkish_meaning.split(/[/,;]/).map(part => foldTurkish(part).trim()).filter(Boolean),
  }));
  return index;
}

function score(value: string, query: string): number {
  if (!value) return 0;
  if (value === query) return 4;
  if (value.startsWith(query)) return 3;
  return value.includes(query) ? 1 : 0;
}

export function searchWords(query: string, limit = 20): Word[] {
  const arabic = foldArabic(query);
  if (arabic) {
    const bare = arabic.replace(/^ال(?=..)/, "");
    return rank(e => Math.max(
      ...e.arabic.flatMap(form => [score(form, arabic), score(form.replace(/^ال(?=..)/, ""), bare)]),
      e.root === bare ? 3.5 : 0,
    ), limit);
  }
  const text = foldTurkish(query).trim();
  if (!text) return [];
  const sound = text.replace(/ /g, "");
  return rank(e => Math.max(
    ...e.meaning.map(part => Math.max(score(part, text), part.split(" ").includes(text) ? 3.2 : 0)),
    score(e.sound, sound) * 0.95,
  ), limit);
}

function rank(rate: (entry: Entry) => number, limit: number): Word[] {
  return entries()
    .map(e => ({ word: e.word, value: rate(e) }))
    .filter(x => x.value > 0)
    .sort((a, b) => b.value - a.value || wordCount(b.word.id) - wordCount(a.word.id))
    .slice(0, limit)
    .map(x => x.word);
}
