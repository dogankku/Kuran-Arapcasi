// Ders yazımı (Tanzil Simple) ile Mushaf yazımını (Tanzil Uthmani) kelime kelime eşler.
// İki metin aynıdır; yalnızca yazım ve bazı kelimelerin ayrı/bitişik oluşu farklıdır
// (يَا أَيُّهَا ↔ يَٰٓأَيُّهَا gibi).
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

const MARKS = /[\u0610-\u061A\u064B-\u065F\u06D6-\u06ED\u08D0-\u08FF\u0640\u200C-\u200F\u2060\uFEFF]/g;
const LETTER = /[\u0621-\u064A]/;

/** Hareke, hemze ve elif yazım farklarını yok sayan iskelet. */
export function skeleton(text) {
  return text
    .normalize("NFC")
    .replace(/\u0670/g, "ا")
    .replace(MARKS, "")
    .replace(/[أإآٱ]/g, "ا")
    .replace(/ؤ/g, "و")
    .replace(/[ئىی]/g, "ي")
    .replace(/ء/g, "")
    .replace(/ة/g, "ه")
    .replace(/[^\u0621-\u064A]/g, "")
    .replace(/ا/g, "");
}

const BASMALA = ["بسم", "الله", "الرحمن", "الرحيم"].map(skeleton);

/** scripts/reference/quran-simple.txt → "sure:ayet" → kelimeler */
export function loadSimple(root) {
  const file = join(root, "scripts", "reference", "quran-simple.txt");
  if (!existsSync(file)) throw new Error(`Eksik dosya: ${file}`);
  const ayahs = new Map();
  for (const line of readFileSync(file, "utf8").split(/\r?\n/)) {
    if (!line || line.startsWith("#")) continue;
    const [surah, ayah, text] = line.split("|");
    let words = text.split(/\s+/).filter(word => LETTER.test(word));
    if (surah !== "1" && ayah === "1" && BASMALA.every((part, i) => skeleton(words[i] ?? "") === part)) {
      words = words.slice(4);
    }
    ayahs.set(`${surah}:${ayah}`, words);
  }
  return ayahs;
}

function distance(a, b) {
  if (a === b) return 0;
  const row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let previous = row[0];
    row[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const current = row[j];
      row[j] = Math.min(row[j] + 1, row[j - 1] + 1, previous + (a[i - 1] === b[j - 1] ? 0 : 1));
      previous = current;
    }
  }
  return row[b.length];
}

/** Her `simple` kelimesi için karşılık gelen Mushaf kelimesinin 0 tabanlı sırasını döndürür. */
export function alignWords(simple, uthmani) {
  const s = simple.map(skeleton);
  const u = uthmani.map(skeleton);
  const moves = [[1, 1], [2, 1], [3, 1], [1, 2]];
  const best = new Map([["0,0", [0, null]]]);
  for (let i = 0; i <= s.length; i++) {
    for (let j = 0; j <= u.length; j++) {
      const here = best.get(`${i},${j}`);
      if (!here) continue;
      for (const [di, dj] of moves) {
        if (i + di > s.length || j + dj > u.length) continue;
        const cost = here[0] + distance(s.slice(i, i + di).join(""), u.slice(j, j + dj).join("")) + (di + dj - 2) * 0.1;
        const key = `${i + di},${j + dj}`;
        if (!best.has(key) || best.get(key)[0] > cost) best.set(key, [cost, [i, j]]);
      }
    }
  }
  const map = new Array(s.length).fill(0);
  let at = `${s.length},${u.length}`;
  if (!best.has(at)) return null;
  while (at !== "0,0") {
    const [i, j] = at.split(",").map(Number);
    const [pi, pj] = best.get(at)[1];
    for (let k = pi; k < i; k++) map[k] = Math.min(pj + (k - pi), j - 1);
    at = `${pi},${pj}`;
  }
  return map;
}

/** İfadeyi ayette arar; [başlangıç, bitiş] (0 tabanlı, `simple` kelimeleri) ya da null. */
export function locate(words, phrase) {
  const needle = skeleton(phrase);
  for (let start = 0; start < words.length; start++) {
    let text = "";
    for (let end = start; end < words.length; end++) {
      text += skeleton(words[end]);
      if (text === needle) return [start, end];
      if (text.length > needle.length) break;
    }
  }
  return null;
}

/** Duraklama işaretleri çıkarılmış birebir metin. */
export function cleanText(words) {
  return words.join(" ").replace(/[\u06D6-\u06ED]/g, "").normalize("NFC");
}
