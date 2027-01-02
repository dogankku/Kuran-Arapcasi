// Kur'an Oku ekranının verileri.
//  · Metin ve çözümleme: siteyle birlikte gelen /quran/{sure}.json (Tanzil + Quranic Arabic Corpus)
//  · Türkçe kelime anlamı, ayet kaydı ve kelime zamanlaması: Quran.com
//  · Meal: Diyanet İşleri (Al Quran Cloud)
// Dış servis açılmazsa metin yine görünür; yalnız o ek bilgi eksik kalır.
import { BASE_PATH } from "@/lib/asset";
import { getGlobalAyah } from "@/data/surahList";

export type QuranWord = {
  /** Duraklama işaretiyle birlikte kelime */
  text: string;
  /** Sözlük maddelerinin sırası (sozluk.json) */
  lemmas: number[];
  /** Parça çözümlemesi, lib/morph.ts okur */
  parts: string;
};
export type Verse = { n: number; words: QuranWord[] };
/** [madde, kök, tür, Kur'an'daki geçiş sayısı, kelime kartı numarası (yoksa 0)] */
export type Lemma = [text: string, root: string, kind: "N" | "V" | "P", count: number, wordId: number];

export type Segment = { from: number; to: number; start: number; end: number };
export type AyahAudio = { url: string; segments: Segment[] };

export interface HatimReciter {
  id: string;
  name: string;
  note?: string;
  /** Quran.com okuyuş numarası: kelime zamanlaması olan kayıtlar */
  quranCom?: number;
  /** Zamanlaması olmayan kayıt (Islamic Network) */
  edition?: string;
}
export const HATIM_RECITERS: HatimReciter[] = [
  { id: "alafasy", name: "Mişârî Râşid", quranCom: 7 },
  { id: "husary", name: "Husarî", quranCom: 6 },
  { id: "husary-ogretici", name: "Husarî (öğretici)", note: "Ağır ve tane tane; tekrar etmek için", quranCom: 12 },
  { id: "basit", name: "Abdülbâsıt", quranCom: 2 },
  { id: "minsavi", name: "Minşâvî", quranCom: 9 },
  { id: "muaiqly", name: "Mâhir el-Muaykılî", note: "Kelime takibi yaklaşıktır", edition: "ar.mahermuaiqly" },
];

// ─── Küçük önbellek ─────────────────────────────────────────────────────────
const memory = new Map<string, Promise<unknown>>();
/** Aynı istek bir kez yapılır; hata önbelleğe alınmaz ki tekrar denenebilsin. */
function once<T>(key: string, make: () => Promise<T>): Promise<T> {
  let value = memory.get(key) as Promise<T> | undefined;
  if (!value) {
    value = make();
    memory.set(key, value);
    value.catch(() => memory.delete(key));
  }
  return value;
}
async function json<T>(url: string): Promise<T> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return response.json() as Promise<T>;
}

/**
 * Tanzil metni, idğam/ihfa tenvinini "tenvin + küçük mim" diye kodlar; yazı tipi bunu iklab mimi gibi çizer
 * ve okuyanı yanıltır. Gösterirken Mushaf'taki biçimlerine çevrilir: kaydırılmış (açık) tenvin ve
 * iklabda tek hareke + küçük mim. Dosyadaki metin değişmez.
 */
export function mushafMarks(text: string): string {
  return text
    .replace(/\u064B\u06ED/g, "\u08F0").replace(/\u064C\u06ED/g, "\u08F1").replace(/\u064D\u06E2/g, "\u08F2")
    .replace(/\u064B\u06E2/g, "\u064E\u06E2").replace(/\u064C\u06E2/g, "\u064F\u06E2").replace(/\u064D\u06ED/g, "\u0650\u06ED");
}

// ─── Siteyle gelen veriler ──────────────────────────────────────────────────
type RawSurah = { a: [string, number | number[], string][][] };
export const loadSurah = (surah: number): Promise<Verse[]> => once(`metin:${surah}`, async () => {
  const data = await json<RawSurah>(`${BASE_PATH}/quran/${surah}.json`);
  return data.a.map((words, i) => ({
    n: i + 1,
    words: words.map(([text, lemma, parts]) => ({ text: mushafMarks(text), lemmas: Array.isArray(lemma) ? lemma : [lemma], parts: mushafMarks(parts) })),
  }));
});

export const loadLemmas = (): Promise<Lemma[]> => once("sozluk", async () => (await json<{ m: Lemma[] }>(`${BASE_PATH}/quran/sozluk.json`)).m);

// ─── Dış servisler ──────────────────────────────────────────────────────────
export const loadMeal = (surah: number): Promise<string[]> => once(`meal:${surah}`, async () => {
  const data = await json<{ data: { ayahs: { text: string }[] } }>(`https://api.alquran.cloud/v1/surah/${surah}/tr.diyanet`);
  return data.data.ayahs.map(a => a.text);
});

type GlossPage = {
  verses: { verse_number: number; words: { char_type_name: string; translation?: { text?: string; language_name?: string } }[] }[];
  pagination: { next_page: number | null };
};
const GLOSS_PAGE = 50;
/** Bir ayetin kelime kelime Türkçe anlamları; 50 ayetlik sayfalar hâlinde gelir. */
export async function loadGloss(surah: number, ayah: number): Promise<string[] | null> {
  const page = Math.ceil(ayah / GLOSS_PAGE);
  const table = await once(`anlam:${surah}:${page}`, async () => {
    const data = await json<GlossPage>(`https://api.quran.com/api/v4/verses/by_chapter/${surah}?language=tr&words=true&word_translation_language=tr&per_page=${GLOSS_PAGE}&page=${page}`);
    return new Map(data.verses.map(v => [v.verse_number, v.words.filter(w => w.char_type_name === "word").map(w => (w.translation?.language_name === "turkish" ? w.translation.text ?? "" : ""))]));
  });
  return table.get(ayah) ?? null;
}

type RecitationPage = { audio_files: { verse_key: string; url: string; segments?: (number | string)[][] }[] };
/** Surenin ayet kayıtları ve her kelimenin kayıttaki yeri (milisaniye). */
export const loadRecitation = (reciter: HatimReciter, surah: number, verses: Verse[]): Promise<AyahAudio[]> => once(`ses:${reciter.id}:${surah}`, async () => {
  if (!reciter.quranCom) {
    return verses.map(v => ({ url: `https://cdn.islamic.network/quran/audio/128/${reciter.edition}/${getGlobalAyah(surah, v.n)}.mp3`, segments: [] }));
  }
  const data = await json<RecitationPage>(`https://api.quran.com/api/v4/recitations/${reciter.quranCom}/by_chapter/${surah}?per_page=300&fields=segments`);
  return data.audio_files.map((file, i) => {
    const last = verses[i]?.words.length ?? 0;
    return {
      url: file.url.startsWith("//") ? `https:${file.url}` : /^https?:/.test(file.url) ? file.url : `https://verses.quran.com/${file.url}`,
      segments: (file.segments ?? [])
        .filter(s => s.length >= 4)
        .map(s => ({ from: Number(s[0]), to: Math.min(Number(s[1]), last), start: Number(s[2]), end: Number(s[3]) }))
        .filter(s => s.from < last && s.to > s.from),
    };
  });
});

/** Zamanlaması olmayan kayıtta kelime uzunluklarına göre yaklaşık yer */
export function estimateSegments(words: QuranWord[], durationMs: number): Segment[] {
  const weights = words.map(w => 2 + w.text.replace(/[^\u0621-\u064A\u0671]/g, "").length + (/[\u0653\u0670]/.test(w.text) ? 2 : 0));
  const total = weights.reduce((a, b) => a + b, 0);
  let at = 0;
  return weights.map((weight, i) => {
    const start = at;
    at += (weight / total) * durationMs;
    return { from: i, to: i + 1, start, end: at };
  });
}

/** O anda okunan kelime; kelimeler arasındaki kısa boşlukta bir önceki kelime kalır. */
export function wordAt(segments: Segment[], ms: number): number {
  let current = -1;
  for (const s of segments) {
    if (ms < s.start) break;
    current = s.to - s.from > 1 ? s.from + Math.min(s.to - s.from - 1, Math.floor(((ms - s.start) / Math.max(1, s.end - s.start)) * (s.to - s.from))) : s.from;
  }
  return current;
}
