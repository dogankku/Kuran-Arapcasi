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
import { PATH, emptyTutor, lessonById } from "@/lib/tutor";
import { anchorDrills, canWorkOn, contrastDrills, drillsForMistakes, matchDrills, newWordDrills, placementDrills, retryOf, reviewDrills, skillDrills, stepDrills, studiedMistakes } from "@/lib/drills";
import { SKILLS, emptyHabits, normalizeHabits, profileOf, walkPath } from "@/lib/habits";
import { buildDailyPlan, planLabel } from "@/lib/plan";
import { decisionsOf, insightOf, verdictOf } from "@/lib/coach";
import { emptyProgress, updateProgress } from "@/lib/learning";
import { PASSAGES } from "@/data/generated/passages";
import { ANCHORS } from "@/data/anchors";
import { STORIES } from "@/data/stories";
import { PATHS_BY_SURAH } from "@/data/loci";
import { LESSON_CODES, LETTER_SHAPES } from "@/data/codes";
import { maskOwn, maskScene } from "@/lib/anchors";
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

// ── Hafıza çapaları, hikâyeler, hafıza yolları ──────────────────────────────
const picture = name => existsSync(join(ROOT, "public", name.startsWith("art/") ? `${name}.webp` : `capa/${name}.svg`));
const starred = text => (text.match(/\*/g) ?? []).length % 2 === 0 && /\*[^*]+\*/.test(text);
for (const w of words) {
  const at = `çapa ${w.id} ${w.arabic}`;
  const anchor = ANCHORS[w.id];
  if (!anchor) { report(at, "çapası yok"); continue; }
  const [key, kind, scene, icon] = anchor;
  if (!key || !["a", "b", "y"].includes(kind)) report(at, `anahtar ya da tür hatalı: ${key} ${kind}`);
  if (!starred(scene)) report(at, `anlam işaretlenmemiş: ${scene}`);
  if (/\*/.test(maskScene(scene)) || !maskScene(scene).includes("____")) report(at, `gizlenmiş sahne hatalı: ${maskScene(scene)}`);
  if (!!w.art === !!icon) report(at, w.art ? "hem resmi hem simgesi var" : "ne resmi ne simgesi var");
  if (icon && !picture(icon)) report(at, `simge yok: ${icon}`);
}
for (const id of Object.keys(ANCHORS)) if (!ids.has(Number(id))) report(`çapa ${id}`, "böyle bir kelime yok");
if (maskOwn("Kalede nöbetçi dedi ki: bu kim?", "dedi") !== "Kalede nöbetçi ____ ki: bu kim?" || maskOwn("Bulutun altında bu", "bu / şu") !== "Bulutun altında ____") report("kendi çapası", "anlam gizlenmiyor");
WORD_LESSONS.forEach((lesson, i) => {
  const told = [...(STORIES[i + 1] ?? "").matchAll(/\{(\d+)\|[^}]+\}/g)].map(m => Number(m[1]));
  for (const id of lesson.words) if (told.filter(x => x === id).length !== 1) report(`hikâye ${i + 1}`, `kelime ${id} ${told.includes(id) ? "birden çok" : "geçmiyor"}`);
  for (const id of told) if (!lesson.words.includes(id)) report(`hikâye ${i + 1}`, `başka dersin kelimesi: ${id}`);
});
for (const s of surahs) {
  const path = PATHS_BY_SURAH[s.id];
  if (path?.stations.length !== s.verses.length) report(`hafıza yolu ${s.id}`, `${path?.stations.length ?? 0} durak, ${s.verses.length} ayet`);
  for (const station of path?.stations ?? []) if (!picture(station.picture) || !starred(station.scene)) report(`hafıza yolu ${s.id}`, `durak eksik: ${station.name}`);
}
for (const l of READING.letters) if (!LETTER_SHAPES[l.char]) report(`harf ${l.char}`, "şekil çapası yok");
for (const id of Object.keys(LESSON_CODES)) if (!lessonById[id]) report(`hafıza kodu ${id}`, "böyle bir ders yok");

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
  if (!SKILLS.includes(d.skill)) report(where, `beceri etiketi yok: ${d.id}`);
  if (d.kind === "diz") {
    if ([...d.options].sort().join(" ") !== d.answer.split(" ").sort().join(" ")) report(where, `dizme soruda kelimeler tutmuyor: ${d.answer}`);
    if (!d.hint) report(where, `dizme soruda Türkçe ipucu yok: ${d.answer}`);
    return;
  }
  if (d.kind === "esle") {
    if (!(d.pairs?.length >= 3 && d.pairs.length <= 5) || d.pairs.some(id => !ids.has(id)) || d.mistakeKey) report(where, `eşleştirme hatalı: ${d.pairs}`);
    return;
  }
  if (d.cue && (!d.wordId || !d.hint?.includes("____"))) report(where, `çapa sorusu anlamı gizlemiyor: ${d.hint}`);
  if (d.blank !== undefined && d.text.trim().split(/\s+/)[d.blank] !== d.answer) report(where, `boşluk yanlış yerde: ${d.text} / ${d.answer}`);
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
// Yeniden sorma, karışık tekrar ve zayıf beceri çalışması
const everything = emptyTutor();
everything.placementDone = true;
for (const step of PATH) everything.done[step.id] = { score: 1, at: new Date().toISOString() };
const studied = Object.fromEntries(words.map(w => [w.id, updateProgress(emptyProgress(), w.id % 5 ? "known" : "wrong", new Date(Date.now() - 3 * 86_400_000))]));
for (let round = 0; round < 3; round++) {
  for (const d of newWordDrills(words.slice(round * 40, round * 40 + 40))) { checkDrill("yeni kelime", d); checkDrill("yeniden sorma", retryOf(d)); }
  for (const repetitions of [0, 2, 5]) {
    const at = Object.fromEntries(words.map(w => [w.id, { ...emptyProgress(), repetitions }]));
    const list = reviewDrills(words, at, { hatirlama: 2 });
    if (list.length !== words.length) report("tekrar", `${words.length} kelimeden ${list.length} soru çıktı`);
    for (const d of list) checkDrill(`tekrar ${repetitions}`, d);
  }
  const four = words.slice(round * 4, round * 4 + 4);
  for (const d of [...anchorDrills(four), ...matchDrills(four, "denetim")]) checkDrill("çapa", d);
  for (const skill of SKILLS) {
    const list = skillDrills(skill, everything, studied);
    if (list.length < 8) report(`beceri ${skill}`, `yalnız ${list.length} soru`);
    if (!canWorkOn(skill, everything, studied) || canWorkOn(skill, emptyTutor(), {})) report(`beceri ${skill}`, "konu denetimi yanlış");
    for (const d of list) checkDrill(`beceri ${skill}`, d);
  }
}
// Ana ekranda "zorlandıkların" diye gösterilen her kaydın gerçekten sorusu olmalı
for (const step of PATH) for (const d of stepDrills(step)) if (d.mistakeKey) everything.mistakes[d.mistakeKey] = { key: d.mistakeKey, label: d.mistakeLabel, count: 1, last: new Date().toISOString() };
for (const w of words.slice(0, 60)) everything.mistakes[`okunus:${w.id}`] = { key: `okunus:${w.id}`, label: w.arabic, count: 1, last: new Date().toISOString() };
const open = studiedMistakes(everything);
if (open.length < Object.keys(everything.mistakes).length) report("zorlandıkların", `${Object.keys(everything.mistakes).length - open.length} kayıt çalışılamıyor`);
for (const m of open) if (!drillsForMistakes([m.key]).length) report("zorlandıkların", `sorusu yok: ${m.key}`);
everything.mistakes = {};

const pair = (kind, a, b) => ({ kind, a, b, count: 2, last: new Date().toISOString() });
for (const [kind, a, b, least] of [["harf", "ح", "ه", 4], ["harf", "ا", "ع", 4], ["kelime", "5", "3", 4], ["kural", "İhfa", "İzhar", 2]]) {
  const list = contrastDrills([pair(kind, a, b)]);
  if (list.length < least) report(`karşılaştırma ${a}/${b}`, `yalnız ${list.length} soru`);
  for (const d of list) checkDrill(`karşılaştırma ${a}/${b}`, d);
}
if (contrastDrills([pair("kelime", "99999", "1"), pair("harf", "x", "y"), pair("kural", "yok", "yine yok")]).length) report("karşılaştırma", "bozuk kayıt soru üretti");

// Günlük plan her durumda kurulmalı ve hocanın sözü boş kalmamalı
const slipped = { ...studied, [words[0].id]: { ...studied[words[0].id], known: false, wrongCount: 4, lastAnswer: "wrong" } };
const yesterday = { ...everything, done: Object.fromEntries(Object.entries(everything.done).map(([id, x]) => [id, { ...x, at: new Date(Date.now() - 2 * 86_400_000).toISOString() }])) };
for (const [name, state, progress, needs] of [["ilk gün", { ...emptyTutor(), placementDone: true }, {}, []], ["hepsi bitmiş", yesterday, slipped, ["anchors", "path"]]]) {
  const habits = emptyHabits();
  const profile = profileOf(habits);
  const plan = buildDailyPlan({ state, progress, habits, profile });
  if (!plan.length) report(`plan (${name})`, "boş");
  for (const type of needs) if (!plan.some(item => item.type === type)) report(`plan (${name})`, `bölüm yok: ${type}`);
  for (const item of plan) if (!planLabel(item) || !(item.minutes > 0)) report(`plan (${name})`, `eksik bölüm: ${item.type}`);
  const input = { name: "", state, progress, habits, profile };
  if (!insightOf(input) || !verdictOf(input) || !decisionsOf(input).length) report(`hoca (${name})`, "söz yok");
}
const walked = [[], [], [2], []].reduce((h, slips) => walkPath(h, 1, slips, 7, "2027-01-01"), emptyHabits());
if (walked.paths[1].interval !== 3 || normalizeHabits(JSON.parse(JSON.stringify(walked))).paths[1].interval !== 3) report("hafıza yolu", `aralık yanlış: ${walked.paths[1].interval}`);
for (const [s, a, ...ids_] of PASSAGES) {
  if (!quran.has(`${s}:${a}`)) report("anlaşılır ayet", `${s}:${a} yok`);
  for (const id of ids_) if (id && !ids.has(id)) report("anlaşılır ayet", `${s}:${a} tanımsız kelime ${id}`);
}

for (const l of READING.lessons) for (const rule of l.rules ?? []) {
  if (!drillsForMistakes([`rule:${rule}`]).length) report(`kural ${rule}`, "alıştırması yok");
}
for (const w of words) {
  for (const mode of ["meaning", "reverse", "root", "kind", "read", "cloze", "picture", "anchor"]) {
    const q = buildQuestion(w, mode);
    if (!q) continue;
    if (q.options.length !== 4 || new Set(q.options).size !== 4) report(`soru ${mode} ${w.arabic}`, q.options.join(" / "));
    if (mode === "meaning" || mode === "reverse" || mode === "picture" || mode === "anchor") {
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
