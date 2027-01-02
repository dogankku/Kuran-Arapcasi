// Kur'an metni ve kelime çözümleme verisini üretir.
//
//   node scripts/build-quran-data.mjs
//
// Çıktılar:
//   public/quran/{1..114}.json      sure metni + kelime kelime çözümleme
//   public/quran/sozluk.json        sözlük maddeleri (kök, sıklık, kelime kartı bağlantısı)
//   src/data/generated/vocabStats.ts  kelime kartlarının Kur'an'daki sıklığı ve öğrenme sırası
//   src/data/generated/phrases.ts     uygulamadaki Arapça ifadelerin ayetteki yeri (hafız sesi için)
//   src/data/generated/conjugation.ts Kur'an'dan gerçek fiil çekimleri (alıştırma için)
//
// Kaynaklar:
//   Metin      : Tanzil Uthmani (https://tanzil.net), alquran.cloud üzerinden, değiştirilmeden.
//   Çözümleme  : Quranic Arabic Corpus (https://corpus.quran.com), github.com/mustafa0x/quran-morphology.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const CACHE = join(ROOT, "scripts", ".cache");
const PUBLIC_DIR = join(ROOT, "public", "quran");
const GENERATED_DIR = join(ROOT, "src", "data", "generated");

const SOURCES = {
  "quran-uthmani.json": "https://api.alquran.cloud/v1/quran/quran-uthmani",
  "quran-morphology.txt": "https://raw.githubusercontent.com/mustafa0x/quran-morphology/master/quran-morphology.txt",
};

const TOTAL_AYAHS = 6236;
const TOTAL_WORDS = 77429;

// ── Yardımcılar ─────────────────────────────────────────────────────────────

async function source(name) {
  const file = join(CACHE, name);
  if (!existsSync(file)) {
    mkdirSync(CACHE, { recursive: true });
    console.log(`indiriliyor: ${SOURCES[name]}`);
    const response = await fetch(SOURCES[name]);
    if (!response.ok) throw new Error(`${name}: HTTP ${response.status}`);
    writeFileSync(file, Buffer.from(await response.arrayBuffer()));
  }
  return readFileSync(file, "utf8");
}

const MARKS = /[\u0610-\u061A\u064B-\u065F\u06D6-\u06ED\u08D0-\u08FF\u0640\u200C-\u200F\u2060\uFEFF]/g;
const LETTER = /[\u0621-\u064A\u066E-\u06D3\u06FA-\u06FF]/;

/** Hareke, hemze ve elif yazım farklarını yok sayan iskelet (metin karşılaştırmak için). */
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

// ── Metin ───────────────────────────────────────────────────────────────────

const BASMALA = ["بسم", "الله", "الرحمن", "الرحيم"].map(skeleton);

/** Duraklama işaretlerini komşu kelimeye ekler; her öğe tek bir gerçek kelimedir. */
function toWords(text) {
  const words = [];
  let lead = "";
  for (const part of text.replace(/\uFEFF/g, "").split(/\s+/).filter(Boolean)) {
    if (LETTER.test(part)) {
      words.push(lead + part);
      lead = "";
    } else if (words.length && !part.includes("۞")) {
      words[words.length - 1] += ` ${part}`;
    } else {
      lead = `${part} `;
    }
  }
  return words;
}

async function loadText() {
  const quran = JSON.parse(await source("quran-uthmani.json"));
  const ayahs = new Map();
  for (const surah of quran.data.surahs) {
    for (const ayah of surah.ayahs) {
      let words = toWords(ayah.text);
      const startsWithBasmala = BASMALA.every((part, i) => skeleton(words[i] ?? "") === part);
      // Fâtiha'da besmele 1. ayettir; diğer surelerde ayetten ayrı gösterilir.
      if (surah.number !== 1 && ayah.numberInSurah === 1 && startsWithBasmala) words = words.slice(4);
      ayahs.set(`${surah.number}:${ayah.numberInSurah}`, words);
    }
  }
  // 37:130 "إِلْ يَاسِينَ" çözümlemede ve ses kayıtlarında tek kelimedir.
  const ilyasin = ayahs.get("37:130");
  if (ilyasin.length === 4) ayahs.set("37:130", [ilyasin[0], ilyasin[1], `${ilyasin[2]} ${ilyasin[3]}`]);
  return ayahs;
}

// ── Çözümleme ───────────────────────────────────────────────────────────────

const PERSON = /^(1|2|3)(M|F)?(S|D|P)$/;

function parseSegment(form, tag, features) {
  const segment = { form: form.normalize("NFC"), tag, flags: [], lemma: null, root: null };
  for (const piece of features.split("|").filter(Boolean)) {
    if (piece.startsWith("LEM:")) segment.lemma = piece.slice(4).normalize("NFC");
    else if (piece.startsWith("ROOT:")) segment.root = piece.slice(5);
    else if (piece.startsWith("FAM:")) continue;
    else if (piece.startsWith("VF:")) segment.flags.push(`F${piece.slice(3)}`);
    else if (piece.startsWith("MOOD:")) segment.flags.push(piece.slice(5));
    else segment.flags.push(piece);
  }
  segment.prefix = segment.flags.includes("PREF");
  segment.suffix = segment.flags.includes("SUFF");
  return segment;
}

const INDEPENDENT = {
  "1S": ["ان", "أَنَا"], "1P": ["نحن", "نَحْنُ"],
  "2MS": ["نت", "أَنْتَ"], "2FS": ["نت", "أَنْتِ"], "2MP": ["نتم", "أَنْتُمْ"], "2D": ["نتم", "أَنْتُمَا"],
  "3MS": ["هو", "هُوَ"], "3FS": ["هي", "هِيَ"],
};
const ATTACHED = {
  "1S": "ـِي", "1P": "ـنَا", "2MS": "ـكَ", "2FS": "ـكِ", "2MP": "ـكُمْ", "2D": "ـكُمَا", "2FP": "ـكُنَّ",
  "3MS": "ـهُ", "3FS": "ـهَا", "3MP": "ـهُمْ", "3FP": "ـهُنَّ", "3D": "ـهُمَا",
};
const PLAIN = { "3MP": "هُمْ", "3FP": "هُنَّ", "3D": "هُمَا" };

/**
 * Korpusun tek maddede topladığı kelimeleri öğrencinin gördüğü biçimlere ayırır:
 * ذا → هَذَا / ذَلِكَ / أُولَئِكَ..., الَّذِي → الَّذِينَ / الَّتِي..., zamirler → ayrı / bitişik.
 */
function entryKey(segment, word) {
  const { flags } = segment;
  if (flags.includes("PRON") && !segment.lemma) {
    const person = flags.find(flag => PERSON.test(flag));
    const bare = skeleton(segment.form);
    const independent = INDEPENDENT[person];
    if (independent && (bare === independent[0] || bare === independent[0].replace(/ا/g, ""))) return independent[1];
    const attached = word.some(other => other !== segment && (other.prefix || other.tag === "P"));
    return PLAIN[person] && !attached ? PLAIN[person] : ATTACHED[person] ?? segment.form;
  }
  if (segment.lemma === "ذا" && flags.includes("DEM")) {
    const near = word.some(other => other.flags.includes("ATT"));
    const far = word.some(other => other.flags.includes("ADDR") || other.flags.includes("DIST"));
    const plural = flags.includes("P");
    const feminine = flags.includes("FS") || flags.includes("F");
    const dual = flags.includes("MD") || flags.includes("FD");
    if (dual) return near ? "هَذَانِ" : "ذَانِكَ";
    if (plural) return near ? "هَؤُلَاءِ" : "أُولَئِكَ";
    if (feminine) return near ? "هَذِهِ" : "تِلْكَ";
    if (near) return "هَذَا";
    return far ? "ذَلِكَ" : "ذَا";
  }
  if (flags.includes("REL") && segment.lemma === "الَّذِي".normalize("NFC")) {
    if (flags.includes("MP")) return "الَّذِينَ";
    if (flags.includes("FS")) return "الَّتِي";
    if (flags.includes("FP")) return "اللَّاتِي";
    if (flags.includes("MD") || flags.includes("FD")) return "اللَّذَانِ";
    return "الَّذِي";
  }
  return segment.lemma ?? segment.form;
}

async function loadMorphology() {
  const words = new Map();
  for (const line of (await source("quran-morphology.txt")).split(/\r?\n/)) {
    const [location, form, tag, features] = line.split("\t");
    if (features === undefined) continue;
    const [surah, ayah, word] = location.split(":");
    const key = `${surah}:${ayah}`;
    if (!words.has(key)) words.set(key, []);
    const list = words.get(key);
    (list[Number(word) - 1] ??= []).push(parseSegment(form, tag, features));
  }
  return words;
}

// ── Ana akış ────────────────────────────────────────────────────────────────

const text = await loadText();
const morphology = await loadMorphology();

let wordTotal = 0;
for (const [key, words] of text) {
  const parsed = morphology.get(key);
  if (!parsed || parsed.length !== words.length) {
    throw new Error(`${key}: metinde ${words.length}, çözümlemede ${parsed?.length} kelime var`);
  }
  wordTotal += words.length;
}
if (text.size !== TOTAL_AYAHS || wordTotal !== TOTAL_WORDS) {
  throw new Error(`Beklenen ${TOTAL_AYAHS} ayet / ${TOTAL_WORDS} kelime, bulunan ${text.size} / ${wordTotal}`);
}

// Sözlük maddeleri: "madde/TÜR" anahtarıyla
const entries = new Map();
function entryOf(segment, word) {
  const key = `${entryKey(segment, word)}/${segment.tag}`.normalize("NFC");
  if (!entries.has(key)) entries.set(key, { key, root: segment.root, pos: segment.tag, count: 0, vocab: 0, at: [] });
  const entry = entries.get(key);
  entry.root ??= segment.root;
  return entry;
}

/** إِنَّمَا, أَنَّمَا ve لِمَ tek kelime olarak öğretilir; korpus bunları iki parçaya ayırır. */
function composite(segments) {
  const parts = segments.filter(segment => !segment.prefix && !segment.suffix);
  const lemmas = parts.map(segment => segment.lemma);
  if (parts.length === 2 && lemmas[1] === "ما" && parts[1].flags.includes("PREV")) {
    if (lemmas[0] === "إِنّ".normalize("NFC")) return [parts[0], "إِنَّمَا"];
    if (lemmas[0] === "أَنّ".normalize("NFC")) return [parts[0], "أَنَّمَا"];
  }
  if (parts.length === 1 && lemmas[0] === "ما" && parts[0].flags.includes("INTG")
    && segments[0].prefix && segments[0].lemma === "ل" && skeleton(segments.map(s => s.form).join("")) === "لم") {
    return [parts[0], "لِمَ"];
  }
  return null;
}

const stems = new Map(); // "s:a" → her kelimenin gövde maddeleri
for (const [key, words] of morphology) {
  stems.set(key, words.map((segments, index) => {
    const whole = composite(segments);
    if (whole) {
      const [segment, name] = whole;
      const wholeKey = `${name}/${segment.tag}`.normalize("NFC");
      if (!entries.has(wholeKey)) entries.set(wholeKey, { key: wholeKey, root: null, pos: segment.tag, count: 0, vocab: 0, at: [] });
      const entry = entries.get(wholeKey);
      entry.count++;
      entry.at.push([key, index, segment, segments]);
      return [entry];
    }
    const found = segments.filter(segment => !segment.prefix && !segment.suffix).map(segment => {
      const entry = entryOf(segment, segments);
      entry.count++;
      entry.at.push([key, index, segment, segments]);
      return entry;
    });
    return found;
  }));
}

// Bitişik harfler (وَ, بِ, لِ, فَ ...) ve bitişik zamirler ayrıca sayılır.
const attachedCounts = new Map();
for (const words of morphology.values()) {
  for (const segments of words) {
    for (const segment of segments) {
      if (segment.prefix && segment.lemma) {
        const key = `${segment.lemma}+${segment.flags.filter(flag => flag !== "PREF").join(",")}`;
        attachedCounts.set(key, (attachedCounts.get(key) ?? 0) + 1);
      }
      if (segment.suffix && segment.flags.includes("PRON")) {
        const person = segment.flags.find(flag => PERSON.test(flag));
        const key = `ek:${person}`;
        attachedCounts.set(key, (attachedCounts.get(key) ?? 0) + 1);
      }
    }
  }
}

mkdirSync(CACHE, { recursive: true });
writeFileSync(join(CACHE, "entries.json"), JSON.stringify(
  [...entries.values()].map(entry => ({
    key: entry.key, root: entry.root, count: entry.count,
    first: `${entry.at[0][0]}:${entry.at[0][1] + 1}`,
  })), null, 0), "utf8");
writeFileSync(join(CACHE, "attached.json"), JSON.stringify([...attachedCounts].sort((a, b) => b[1] - a[1]), null, 0), "utf8");

export { text, morphology, entries, stems, attachedCounts, ROOT, CACHE, PUBLIC_DIR, GENERATED_DIR, PERSON };

// Kelime kartları hazırsa ikinci aşama (kart bağlantıları, ses konumları, çıktı dosyaları)
const vocabFile = join(ROOT, "scripts", "vocab-lemmas.json");
if (existsSync(vocabFile) && process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { emit } = await import("./lib/emit-data.mjs");
  await emit({ text, morphology, entries, stems, ROOT, PUBLIC_DIR, GENERATED_DIR, PERSON, vocabFile });
}
console.log(`tamam: ${text.size} ayet, ${wordTotal} kelime, ${entries.size} sözlük maddesi`);
