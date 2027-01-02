// Veri denetimi: yanlış alıntı, belirsiz soru, kırık bağlantı yayına çıkmasın diye her derlemeden önce çalışır.
//   npm run check
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { alignWords, cleanText, loadSimple, locate } from "./lib/align.mjs";
import { words, MERGED_WORDS } from "@/data/words";
import { grammarTopics } from "@/data/grammar";
import { sentenceAnalyses } from "@/data/sentences";
import { surahs } from "@/data/surahs";
import { morphPatterns } from "@/data/morphology";
import { READING } from "@/data/reading";
import { PHRASE_PLACES } from "@/data/generated/phrases";
import { QURAN_STEMS, WORD_COUNTS, WORD_LESSONS } from "@/data/generated/vocabStats";
import { PATH, drillsForMistakes, lessonById, placementDrills, stepDrills } from "@/lib/tutor";
import { buildQuestion, sharesMeaning } from "@/lib/quiz";
import { describeParts } from "@/lib/morph";
import { SURAH_LIST } from "@/data/surahList";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const problems = [];
const report = (where, what) => problems.push(`${where}: ${what}`);
const nfc = text => text.normalize("NFC").trim();

// ── Kur'an metni ────────────────────────────────────────────────────────────
const simple = loadSimple(ROOT);
const quran = new Map();
let ayahTotal = 0;
for (let s = 1; s <= 114; s++) {
  const data = JSON.parse(readFileSync(join(ROOT, "public", "quran", `${s}.json`), "utf8"));
  if (data.a.length !== SURAH_LIST[s - 1].vc) report(`sure ${s}`, `${data.a.length} ayet var, ${SURAH_LIST[s - 1].vc} olmalı`);
  data.a.forEach((ayah, i) => quran.set(`${s}:${i + 1}`, ayah));
  ayahTotal += data.a.length;
}
if (ayahTotal !== 6236) report("Kur'an metni", `${ayahTotal} ayet`);
let unlabeled = 0;
for (const [ref, ayah] of quran) for (const [text, , parts] of ayah) {
  const described = describeParts(text, parts);
  if (!described.length || described.some(p => !p.label || /undefined|önek$/.test(p.label))) { unlabeled++; if (unlabeled < 6) report(`çözümleme ${ref}`, `${text} (${parts})`); }
}

/** İfade, gösterilen ayette harfi harfine (hareke dahil) geçmeli. */
function verbatim(where, phrase, ref) {
  if (!ref || !simple.has(ref)) return report(where, `kaynak yok: ${ref}`);
  const list = simple.get(ref);
  const found = locate(list, phrase);
  if (!found) return report(where, `"${phrase}" ${ref} ayetinde yok`);
  // Ayet ortasından alınan ifadede son harekeler farklı gösterilmiş olabilir; gövde aynı olmalı
  const strict = text => nfc(text).replace(/[\u064B-\u0652\u0670]+$/u, "").replace(/\u0670/g, "").replace(/ٱ/g, "ا");
  const original = cleanText(list.slice(found[0], found[1] + 1));
  if (strict(original).replace(/\s/g, "") !== strict(phrase).replace(/\s/g, "")) report(where, `yazım farkı: "${phrase}" / ayette "${original}" (${ref})`);
}

// ── Kelimeler ───────────────────────────────────────────────────────────────
const ids = new Set();
const seen = new Map();
for (const w of words) {
  const at = `kelime ${w.id} ${w.arabic}`;
  if (ids.has(w.id)) report(at, "aynı numara iki kez");
  ids.add(w.id);
  const key = `${nfc(w.arabic)}|${w.part_of_speech}`;
  if (seen.has(key)) report(at, `kelime ${seen.get(key)} ile aynı`);
  seen.set(key, w.id);
  for (const field of ["transliteration", "turkish_meaning", "part_of_speech", "memory_hint", "grammar_note", "example_arabic", "example_turkish", "example_ref"]) {
    if (!w[field]?.trim()) report(at, `${field} boş`);
  }
  verbatim(at, w.example_arabic, w.example_ref);
  if (w.art && !existsSync(join(ROOT, "public", "art", `${w.art}.webp`))) report(at, `resim yok: ${w.art}`);
  if (!WORD_COUNTS[w.id]) report(at, "sıklık bilgisi yok (node scripts/build-quran-data.mjs)");
}
const lessonWords = WORD_LESSONS.flatMap(l => l.words);
if (new Set(lessonWords).size !== lessonWords.length) report("kelime dersleri", "aynı kelime iki derste");
for (const id of ids) if (!lessonWords.includes(id)) report(`kelime ${id}`, "hiçbir derste yok");
for (const id of lessonWords) if (!ids.has(id)) report(`kelime dersleri`, `tanımsız kelime ${id}`);
for (const [from, to] of Object.entries(MERGED_WORDS)) {
  if (ids.has(Number(from))) report(`birleşen kelime ${from}`, "hâlâ listede");
  if (!ids.has(to)) report(`birleşen kelime ${from}`, `hedef yok: ${to}`);
}

// ── Gramer, ayet analizi, sureler ───────────────────────────────────────────
for (const g of grammarTopics) {
  const at = `gramer ${g.id} ${g.title}`;
  if (!g.examples.length) report(at, "örnek yok");
  if (g.examples[0]?.ar !== g.example_arabic) report(at, "ana örnek ilk örnek değil");
  for (const e of g.examples) verbatim(at, e.ar, e.ref);
  for (const row of g.table?.rows ?? []) if (row.length !== g.table.head.length) report(at, `tabloda eksik sütun: ${row.join(" | ")}`);
}
for (const s of sentenceAnalyses) for (const part of s.parts ?? [{ ref: s.ref, ar: s.arabic }]) verbatim(`ayet analizi ${s.id}`, part.ar, part.ref);
for (const s of surahs) for (const v of s.verses) verbatim(`sure ${s.id}:${v.number}`, v.arabic, `${s.id}:${v.number}`);

// ── Ses yerleri ─────────────────────────────────────────────────────────────
for (const [phrase, [s, a, first, last, whole]] of Object.entries(PHRASE_PLACES)) {
  const ayah = quran.get(`${s}:${a}`);
  if (!ayah || first < 1 || last < first || last > ayah.length) report(`ses yeri "${phrase}"`, `${s}:${a} ${first}-${last}`);
  else if (whole && (first !== 1 || last !== ayah.length)) report(`ses yeri "${phrase}"`, "bütün ayet değil");
}
const place = (where, p) => { if (p && !(quran.get(`${p[0]}:${p[1]}`)?.length >= p[2])) report(where, `ses yeri geçersiz: ${p.join(":")}`); };
for (const l of READING.letters) place(`harf ${l.char}`, l.example.audio);
for (const l of READING.lessons) {
  for (const item of l.items ?? []) {
    place(`okuma ${l.id} ${item.ar}`, item.audio);
    if (l.rules && item.rule && !l.rules.includes(item.rule)) report(`okuma ${l.id}`, `tanımsız kural: ${item.rule}`);
  }
  for (const v of l.verses ?? []) {
    if (quran.get(`${l.surah}:${v.n}`)?.length !== v.words.length) report(`okuma ${l.id} ${v.n}. ayet`, "kelime sayısı ses kaydıyla uyuşmuyor");
  }
}

// ── Alıştırmalar ────────────────────────────────────────────────────────────
function checkDrill(where, d) {
  if (!d.options.includes(d.answer)) report(where, `doğru cevap seçeneklerde yok: ${d.prompt} ${d.text ?? ""}`);
  if (new Set(d.options).size !== d.options.length) report(where, `aynı seçenek iki kez: ${d.prompt} ${d.text ?? ""} → ${d.options.join(" / ")}`);
  if (d.options.length < 2) report(where, `tek seçenek: ${d.prompt} ${d.text ?? ""}`);
  if (!d.text && !d.audio && d.prompt.startsWith("Dinle")) report(where, `dinleme sorusunda ses yok: ${d.id}`);
  if (d.text && d.text === d.answer) report(where, `cevap sorunun içinde: ${d.text}`);
}
for (let round = 0; round < 5; round++) {
  for (const step of PATH) {
    const drills = stepDrills(step);
    if (drills.length < 3) report(`adım ${step.id} ${step.title}`, `yalnız ${drills.length} alıştırma`);
    for (const d of drills) checkDrill(`adım ${step.id}`, d);
  }
  const placement = placementDrills();
  for (const d of [...placement.reading, ...placement.words]) checkDrill("seviye testi", d);
}
for (const l of READING.lessons) for (const rule of l.rules ?? []) {
  if (!drillsForMistakes([`rule:${rule}`]).length) report(`kural ${rule}`, "alıştırması yok");
}
for (const w of words) {
  for (const mode of ["meaning", "reverse", "root", "kind"]) {
    const q = buildQuestion(w, mode);
    if (!q) continue;
    if (q.options.length !== 4 || new Set(q.options).size !== 4) report(`soru ${mode} ${w.arabic}`, q.options.join(" / "));
    if (mode === "meaning" || mode === "reverse") {
      const rivals = q.options.filter(o => o !== q.answer).map(o => words.find(x => (mode === "meaning" ? x.turkish_meaning : x.arabic) === o));
      for (const r of rivals) if (r && r.id !== w.id && sharesMeaning(r, w)) report(`soru ${mode} ${w.arabic}`, `belirsiz seçenek: ${r.arabic} ${r.turkish_meaning}`);
    }
  }
}
for (const p of morphPatterns) if (!p.examples.length) report(`kalıp ${p.id}`, "örnek yok");
void alignWords; void lessonById;

// ── Sonuç ───────────────────────────────────────────────────────────────────
const covered = Object.values(WORD_COUNTS).reduce((sum, [stems]) => sum + stems, 0);
console.log(`${words.length} kelime, ${grammarTopics.length} gramer konusu, ${sentenceAnalyses.length} ayet analizi, ${READING.lessons.length} okuma dersi, yolda ${PATH.length} adım.`);
console.log(`Bütün kelimelerin Kur'an metnindeki payı: %${((100 * covered) / QURAN_STEMS).toFixed(1)}`);
if (problems.length) {
  console.error(`\n${problems.length} sorun:\n  ${problems.slice(0, 80).join("\n  ")}`);
  process.exit(1);
}
console.log("Veri denetimi temiz.");
