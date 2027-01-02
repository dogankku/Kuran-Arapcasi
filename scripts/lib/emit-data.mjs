// build-quran-data.mjs'in ikinci aşaması: kelime kartlarını korpusa bağlar ve çıktı dosyalarını yazar.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { alignWords, cleanText, loadSimple, locate, skeleton } from "./align.mjs";

/** Namaz sureleri, okuma yolundaki sırayla: kelimeleri 1. kademeyi oluşturur. */
const PRAYER_SURAHS = [1, 112, 113, 114, 108, 103, 110, 111, 109, 106, 105, 107];
const LESSON_SIZE = 8;

const nfc = text => text.normalize("NFC");

/** Karşılaştırma için: son hareke, sükun ve yazım farkları atılır, iç harekeler kalır. */
function vocalic(text) {
  return nfc(text)
    .replace(/[\u06D6-\u06ED\u0610-\u061A\u0653\u0640]/g, "")
    .replace(/\u0670/g, "ا")
    .replace(/ٱ/g, "ا")
    .replace(/[ىی]/g, "ي")
    .replace(/\u0652/g, "")
    .replace(/\u064Bا$/g, "")
    .replace(/\u064E(?=ا)/g, "").replace(/\u0650(?=ي)/g, "").replace(/\u064F(?=و)/g, "")
    .replace(/[\u064B-\u0650]+$/g, "");
}

/** Mushaf yazımındaki biçimi ders yazımına yaklaştırıp aynı karşılaştırmaya sokar. */
function vocalicUthmani(text) {
  return vocalic(nfc(text)
    .replace(/[\u06D6-\u06ED]/g, "")
    .replace(/آ/g, "ا") // Mushafta elif üzerindeki işaret uzatmadır
    .replace(/ءَا|ـَٔا/g, "آ")
    .replace(/و\u0670/g, "ا").replace(/ى\u0670(?=[\u0621-\u064A])/g, "ا")
    .replace(/^([\u0621-\u064A])([\u064B-\u0650]?)\u0651/, "$1$2")
    .replace(/^([\u0621-\u064A])\u0651/, "$1"));
}

function similarity(a, b) {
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

const toTs = (name, type, value, comment) =>
  `// OTOMATİK ÜRETİLDİ: node scripts/build-quran-data.mjs\n// ${comment}\nexport const ${name}: ${type} = ${JSON.stringify(value)};\n`;

export async function emit({ text, morphology, entries, stems, ROOT, PUBLIC_DIR, GENERATED_DIR, PERSON, vocabFile }) {
  const load = async name => import(pathToFileURL(join(ROOT, "src", "data", `${name}.ts`)).href);
  const { words } = await load("words");
  const vocab = JSON.parse(readFileSync(vocabFile, "utf8"));
  const simple = loadSimple(ROOT);

  // ── 1) Sözlük maddelerini kelime kartlarına bağla ─────────────────────────
  const counts = new Map(words.map(word => [word.id, 0]));
  for (const [id, { keys }] of Object.entries(vocab)) {
    for (const key of keys) {
      const entry = entries.get(nfc(key));
      if (!entry) throw new Error(`Kelime ${id}: korpusta "${key}" maddesi yok`);
      if (entry.vocab && entry.vocab !== Number(id)) throw new Error(`"${key}" iki karta bağlı: ${entry.vocab}, ${id}`);
      entry.vocab = Number(id);
    }
  }
  let stemTotal = 0;
  for (const entry of entries.values()) {
    stemTotal += entry.count;
    if (entry.vocab) counts.set(entry.vocab, counts.get(entry.vocab) + entry.count);
  }

  // Bitişik harf ve zamirlerin sayısı
  const attached = new Map();
  for (const list of morphology.values()) {
    for (const segments of list) {
      for (const segment of segments) {
        if (segment.prefix && segment.lemma) {
          const key = `${segment.lemma}+${segment.flags.filter(flag => flag !== "PREF").join(",")}`;
          attached.set(key, (attached.get(key) ?? 0) + 1);
        } else if (segment.suffix && segment.flags.includes("PRON")) {
          const key = `ek:${segment.flags.find(flag => PERSON.test(flag))}`;
          attached.set(key, (attached.get(key) ?? 0) + 1);
        }
      }
    }
  }
  const frequency = new Map(words.map(word => [
    word.id,
    counts.get(word.id) + (vocab[word.id]?.attached ?? []).reduce((sum, key) => sum + (attached.get(key) ?? 0), 0),
  ]));

  // ── 2) Sure dosyaları ve sözlük ───────────────────────────────────────────
  mkdirSync(PUBLIC_DIR, { recursive: true });
  mkdirSync(GENERATED_DIR, { recursive: true });
  const index = new Map([...entries.values()].map((entry, i) => [entry, i]));
  const code = segment => {
    const kind = segment.prefix ? "p" : segment.suffix ? "s" : segment.tag;
    const flags = segment.flags.filter(flag => flag !== "PREF" && flag !== "SUFF");
    return [kind, ...flags].join(",");
  };
  for (let surah = 1; surah <= 114; surah++) {
    const ayahs = [];
    for (let ayah = 1; text.has(`${surah}:${ayah}`); ayah++) {
      const key = `${surah}:${ayah}`;
      ayahs.push(text.get(key).map((word, i) => {
        const segments = morphology.get(key)[i];
        const own = stems.get(key)[i].map(entry => index.get(entry));
        const parts = segments.length === 1
          ? code(segments[0])
          : segments.map(segment => `${segment.form}=${code(segment)}`).join("+");
        return [word, own.length === 1 ? own[0] : own, parts];
      }));
    }
    writeFileSync(join(PUBLIC_DIR, `${surah}.json`), JSON.stringify({ s: surah, a: ayahs }), "utf8");
  }
  writeFileSync(join(PUBLIC_DIR, "sozluk.json"), JSON.stringify({
    kaynak: "Metin: Tanzil Uthmani (tanzil.net). Çözümleme: Quranic Arabic Corpus (corpus.quran.com).",
    m: [...entries.values()].map(entry => [entry.key.replace(/\/[NVP]$/, ""), entry.root ?? "", entry.pos, entry.count, entry.vocab]),
  }), "utf8");

  // ── 3) Öğrenme sırası ve kelime dersleri ──────────────────────────────────
  const attachedOwner = new Map();
  for (const [id, { attached: list }] of Object.entries(vocab)) for (const key of list ?? []) attachedOwner.set(key, Number(id));
  const lessons = [];
  const placed = new Set();
  const addLessons = (ids, level, title) => {
    const size = Math.max(5, Math.ceil(ids.length / Math.max(1, Math.round(ids.length / LESSON_SIZE))));
    for (let i = 0; i < ids.length; i += size) {
      const part = ids.slice(i, i + size);
      const total = Math.ceil(ids.length / size);
      lessons.push({ level, title: total > 1 ? `${title} ${Math.floor(i / size) + 1}` : title, words: part });
    }
  };
  const { SURAH_LIST } = await load("surahList");
  for (const surah of PRAYER_SURAHS) {
    const fresh = [];
    for (let ayah = 1; morphology.has(`${surah}:${ayah}`); ayah++) {
      const key = `${surah}:${ayah}`;
      morphology.get(key).forEach((segments, i) => {
        for (const segment of segments) {
          let id = 0;
          if (segment.prefix && segment.lemma) id = attachedOwner.get(`${segment.lemma}+${segment.flags.filter(f => f !== "PREF").join(",")}`) ?? 0;
          else if (segment.suffix && segment.flags.includes("PRON")) {
            // Fiilin kendi öznesi olan ekler (كَفَرُوا) çekim konusudur; kelime kartı sayılmaz.
            const person = segment.flags.find(f => PERSON.test(f));
            const verb = segments.find(other => other.tag === "V");
            if (!verb || !verb.flags.includes(person)) id = attachedOwner.get(`ek:${person}`) ?? 0;
          }
          if (id && !placed.has(id)) { placed.add(id); fresh.push(id); }
        }
        for (const entry of stems.get(key)[i]) {
          if (entry.vocab && !placed.has(entry.vocab)) { placed.add(entry.vocab); fresh.push(entry.vocab); }
        }
      });
    }
    if (fresh.length) addLessons(fresh, 1, SURAH_LIST[surah - 1].tr.replace(/^(El|Er|Es|Eş|En|Et|Ed|Ez)-/, ""));
  }
  const rest = words.filter(word => !placed.has(word.id)).sort((a, b) => frequency.get(b.id) - frequency.get(a.id) || a.id - b.id);
  const cuts = [[2, 160], [3, 180], [4, Infinity]];
  let from = 0;
  for (const [level, size] of cuts) {
    const part = rest.slice(from, from + size).map(word => word.id);
    from += size;
    if (part.length) addLessons(part, level, level === 2 ? "Sık kelimeler" : level === 3 ? "Kıssa ve hüküm" : "Derinleşme");
  }

  const order = lessons.flatMap(lesson => lesson.words);
  const known = new Set();
  let covered = 0;
  const milestones = [];
  for (const id of order) {
    known.add(id);
    covered += counts.get(id);
    milestones.push(Math.round((covered / stemTotal) * 1000) / 10);
  }

  writeFileSync(join(GENERATED_DIR, "vocabStats.ts"),
    `// OTOMATİK ÜRETİLDİ: node scripts/build-quran-data.mjs\n`
    + `// Kaynak: Quranic Arabic Corpus (corpus.quran.com).\n\n`
    + `/** Kur'an'daki kelime gövdelerinin toplamı (kapsam hesabının paydası). */\nexport const QURAN_STEMS = ${stemTotal};\n\n`
    + `/** Kelime id → [gövde olarak geçtiği yer sayısı, bitişik kullanımlarla birlikte toplam geçiş] */\n`
    + `export const WORD_COUNTS: Record<number, [number, number]> = ${JSON.stringify(Object.fromEntries(words.map(w => [w.id, [counts.get(w.id), frequency.get(w.id)]])))};\n\n`
    + `/** Kelime dersleri, öğrenme sırasıyla. 1. kademe namaz surelerinin kelimeleridir. */\n`
    + `export const WORD_LESSONS: { level: 1 | 2 | 3 | 4; title: string; words: number[] }[] = ${JSON.stringify(lessons)};\n`, "utf8");

  // ── 4) Arapça ifadelerin ayetteki yeri (hafız sesi) ───────────────────────
  const aligned = new Map();
  const mapOf = key => {
    if (!aligned.has(key)) aligned.set(key, alignWords(simple.get(key), text.get(key)));
    return aligned.get(key);
  };
  const phrases = new Map();
  const missing = [];
  const put = (phrase, place) => { const k = nfc(phrase.trim()); if (k && place && !phrases.has(k)) phrases.set(k, place); };
  const putPhrase = (phrase, ref, where) => {
    if (!phrase || !ref) return null;
    const words_ = simple.get(ref);
    const found = words_ && locate(words_, phrase);
    if (!found) { missing.push(`${where}: "${phrase}" ${ref}`); return null; }
    const map = mapOf(ref);
    const [surah, ayah] = ref.split(":").map(Number);
    const place = [surah, ayah, map[found[0]] + 1, map[found[1]] + 1];
    put(phrase, place);
    return { place, range: found, ref };
  };

  const bestPlace = (headword, keys, accept = () => true) => {
    const target = vocalic(headword);
    const withArticle = /^ال/.test(headword);
    const whole = keys.length > 0 && keys.every(key => /^(هَذَا|هَذِهِ|هَؤُلَاءِ|ذَلِكَ|تِلْكَ|أُولَئِكَ|لِمَ|إِنَّمَا)\/|^ال/.test(nfc(key)));
    let best = null;
    for (const key of keys) {
      for (const [ref, i, segment, segments] of entries.get(nfc(key))?.at ?? []) {
        if (!accept(segment)) continue;
        const conjunction = s => s.prefix && /^[وفأ]$/.test(s.lemma ?? "");
        const stem = whole ? segments.filter(s => !conjunction(s)).map(s => s.form).join("")
          : withArticle ? segments.filter(s => !s.suffix).map(s => s.form).join("") : segment.form;
        const extra = segments.reduce((sum, s) => sum + (s === segment || (whole && !conjunction(s)) ? 0
          : s.flags.includes("DET") ? (withArticle ? 0 : 1) : s.prefix ? 4 : 3), 0);
        const gap = similarity(vocalicUthmani(stem), target);
        if (gap > 1) continue; // başka bir çekimin sesini çalmaktansa cihaz sesine bırak
        const score = extra + 2 * gap;
        if (!best || score < best[0]) {
          const [surah, ayah] = ref.split(":").map(Number);
          best = [score, [surah, ayah, i + 1, i + 1]];
        }
      }
    }
    return best?.[1] ?? null;
  };

  for (const word of words) {
    const keys = vocab[word.id]?.keys ?? [];
    const place = bestPlace(word.arabic, keys);
    if (place) put(word.arabic, place);
    if (word.muzari) {
      const p = bestPlace(word.muzari, keys, s => s.flags.includes("IMPF") && s.flags.includes("3MS") && !s.flags.includes("PASS"));
      if (p) put(word.muzari, p);
    }
    putPhrase(word.example_arabic, word.example_ref, `kelime ${word.id}`);
  }

  const { grammarTopics } = await load("grammar");
  for (const topic of grammarTopics) {
    putPhrase(topic.example_arabic, topic.example_ref, `gramer ${topic.id}`);
    for (const example of topic.examples ?? []) putPhrase(example.ar, example.ref, `gramer ${topic.id}`);
  }

  // Bir ifadenin parçalarını sırayla ayetteki kelimelere bağlar (وَ + انْحَرْ gibi alt parçalar dahil)
  const putTokens = (tokens, located) => {
    if (!located) return [];
    const [start, end] = located.range;
    const words_ = simple.get(located.ref).slice(start, end + 1).map(skeleton);
    const map = mapOf(located.ref);
    const [surah, ayah] = located.ref.split(":").map(Number);
    const places = [];
    let at = 0;
    let used = 0;
    for (const token of tokens) {
      const size = skeleton(token).length;
      const first = at;
      let rest = size;
      while (rest > 0 && at < words_.length) {
        const take = Math.min(rest, words_[at].length - used);
        used += take;
        rest -= take;
        if (used >= words_[at].length && rest >= 0) { if (rest > 0 || used === words_[at].length) { at++; used = 0; } }
      }
      const last = Math.max(first, used === 0 ? at - 1 : at);
      const place = [surah, ayah, map[start + Math.min(first, words_.length - 1)] + 1, map[start + Math.min(last, words_.length - 1)] + 1];
      places.push(place);
      put(token, place);
    }
    return places;
  };

  const { sentenceAnalyses } = await load("sentences");
  const sentenceWords = {};
  const vocabIn = place => {
    const found = [];
    for (let i = place[2]; i <= place[3]; i++) for (const entry of stems.get(`${place[0]}:${place[1]}`)[i - 1]) found.push(entry.vocab);
    return found;
  };
  for (const sentence of sentenceAnalyses) {
    const places = [];
    for (const part of sentence.parts ?? [{ ref: sentence.ref, ar: sentence.arabic }]) {
      const located = putPhrase(part.ar, part.ref, `ayet ${sentence.id}`);
      if (located) places.push(located);
    }
    if (places.length === 1) putTokens(sentence.tokens.map(t => t.arabic), places[0]);
    sentenceWords[`s${sentence.id}`] = places.flatMap(p => vocabIn(p.place));
  }
  for (const topic of grammarTopics) {
    const place = phrases.get(nfc(topic.example_arabic));
    if (place) sentenceWords[`g${topic.id}`] = vocabIn(place);
  }

  // Kısa sureler (q..): her kelimenin kartı, tekrarlarıyla; "bu surenin yüzde kaçını tanıyorsun" hesabı için
  for (const surah of PRAYER_SURAHS) {
    const ids = [];
    for (let ayah = 1; stems.has(`${surah}:${ayah}`); ayah++) ids.push(...stems.get(`${surah}:${ayah}`).flat().map(entry => entry.vocab));
    sentenceWords[`q${surah}`] = ids;
  }

  const { surahs } = await load("surahs");
  for (const surah of surahs) {
    for (const verse of surah.verses) {
      const ref = `${surah.id}:${verse.number}`;
      const located = putPhrase(verse.arabic, ref, `sure ${ref}`);
      putTokens(verse.words.map(w => w.arabic), located);
    }
  }

  const { morphPatterns } = await load("morphology");
  const allForms = new Map();
  for (const [key, list] of morphology) {
    list.forEach((segments, i) => {
      const whole = segments.map(s => s.form).join("");
      const core = segments.filter(s => !s.flags.includes("DET")).map(s => s.form).join("");
      for (const form of [whole, core]) {
        const k = vocalicUthmani(form);
        if (!allForms.has(k)) { const [s, a] = key.split(":").map(Number); allForms.set(k, [s, a, i + 1, i + 1]); }
      }
    });
  }
  for (const pattern of morphPatterns) for (const example of pattern.examples) put(example.arabic, allForms.get(vocalic(example.arabic)));
  const { READING } = await load("reading");
  for (const lesson of READING.lessons) {
    for (const item of lesson.items ?? []) {
      if (item.audio) continue;
      if (item.ref && simple.get(item.ref) && locate(simple.get(item.ref), item.ar)) putPhrase(item.ar, item.ref, `okuma ${lesson.id}`);
      else if (item.ar.length > 2) put(item.ar, allForms.get(vocalic(item.ar)));
    }
  }

  // Ayetin tamamını kaplayan ifadelerde beşinci eleman 1'dir: kelime kelime değil, bütün ayet kaydı çalınır.
  const withWhole = [...phrases].map(([phrase, place]) =>
    [phrase, place[2] === 1 && place[3] === text.get(`${place[0]}:${place[1]}`).length ? [...place, 1] : place]);
  writeFileSync(join(GENERATED_DIR, "phrases.ts"), toTs(
    "PHRASE_PLACES", "Record<string, [number, number, number, number, 1?]>", Object.fromEntries(withWhole),
    "Arapça ifade → [sure, ayet, ilk kelime, son kelime, bütün ayet mi]: tilavet kaydının yeri."), "utf8");
  writeFileSync(join(GENERATED_DIR, "sentenceWords.ts"), toTs(
    "SENTENCE_WORDS", "Record<string, number[]>", sentenceWords,
    "Ayet analizi (s..), gramer örneği (g..) ve kısa sure (q..) → içindeki kelime kartları; kartı olmayan kelime 0."), "utf8");

  // ── 5) Gerçek fiil çekimleri ──────────────────────────────────────────────
  const verbs = words.filter(word => word.part_of_speech === "fiil");
  const pool = new Map();
  for (const verb of verbs) {
    for (const key of vocab[verb.id]?.keys ?? []) {
      for (const [ref, i, segment, segments] of entries.get(nfc(key)).at) {
        if (segment.tag !== "V") continue;
        const person = segment.flags.find(flag => PERSON.test(flag));
        if (!person || /D$/.test(person)) continue;
        const others = segments.filter(s => s !== segment);
        if (others.some(s => s.prefix && !/^[وف]$/.test(s.lemma ?? ""))) continue;
        if (others.some(s => s.suffix && s.flags.includes("PRON") && !s.flags.includes(person))) continue;
        if (others.filter(s => s.suffix).length > 1) continue;
        const tense = segment.flags.includes("PERF") ? "mazi" : segment.flags.includes("IMPV") ? "emir" : "muzari";
        const mood = segment.flags.includes("JUS") ? "cezm" : segment.flags.includes("SUBJ") ? "nasb" : "";
        const passive = segment.flags.includes("PASS");
        const map = mapOf(ref);
        const at = map.indexOf(i);
        if (at < 0 || map.indexOf(i, at + 1) >= 0) continue;
        let form = cleanText([simple.get(ref)[at]]);
        if (others.some(s => s.prefix)) continue; // önek almayan temiz biçimler
        form = form.replace(/\s/g, "");
        const slot = [tense, mood, passive ? "P" : "", person].join("|");
        if (!pool.has(slot)) pool.set(slot, new Map());
        const forms = pool.get(slot);
        if (!forms.has(form)) forms.set(form, { w: verb.id, f: form, a: [...ref.split(":").map(Number), i + 1], n: 0 });
        forms.get(form).n++;
      }
    }
  }
  const conjugation = [];
  for (const [slot, forms] of pool) {
    const [tense, mood, passive, person] = slot.split("|");
    const seenVerb = new Set();
    const list = [...forms.values()].sort((a, b) => frequency.get(b.w) - frequency.get(a.w) || b.n - a.n)
      .filter(item => (seenVerb.has(item.w) ? false : seenVerb.add(item.w))).slice(0, 14);
    for (const item of list) conjugation.push({ w: item.w, f: item.f, a: item.a, t: tense, p: person, ...(mood ? { m: mood } : {}), ...(passive ? { e: 1 } : {}) });
  }
  writeFileSync(join(GENERATED_DIR, "conjugation.ts"), toTs(
    "CONJUGATION", `{ w: number; f: string; a: [number, number, number]; t: "mazi" | "muzari" | "emir"; p: string; m?: "cezm" | "nasb"; e?: 1 }[]`, conjugation,
    "Kur'an'da geçen gerçek fiil biçimleri (w: kelime id, f: biçim, a: yer, t: zaman, p: kişi, m: hâl, e: edilgen)."), "utf8");

  // ── 6) Gramer alıştırmaları: çözümlemesi belli, kartlardan tanınan gerçek kelimeler ──
  const level = new Map(lessons.flatMap((lesson, i) => lesson.words.map(id => [id, i])));
  /** Mushaf kelimesinin ders yazımındaki karşılığı; bire bir eşleşmiyorsa null. */
  const simpleForm = (ref, i) => {
    const map = mapOf(ref);
    const at = map.indexOf(i);
    return at < 0 || map.indexOf(i, at + 1) >= 0 ? null : cleanText([simple.get(ref)[at]]).replace(/\s/g, "");
  };
  const practice = { hal: [], belirlilik: [], cins: [], ortac: [], ikili: [], yasak: [] };
  const wordOf = new Map(words.map(word => [word.id, word]));
  const isNoun = id => wordOf.get(id)?.part_of_speech === "isim";
  // Korpusta işaretlemesi tartışmalı ya da bağlam dışında yanıltan örnekler
  const SKIP = new Set(["جَانٌّ", "الْجَانَّ", "جِنَّةٍ", "الْجِنَّ", "الْقَلْبِ", "أَوْلِيَاءَ قَلِيلًا", "الْقَرْيَةِ الظَّالِمِ", "أَيَّامٍ أُخَرَ", "لَا تَجِدُوا", "لَا تَصْبِرُوا", "لَا تَسْمَعُوا", "لَا تَأْمَنَّا"]);
  const GENDERLESS = new Set(["غَيْر", "أَحَد", "كُفُو", "حَاسِد", "غَاسِق"]); // cinsiyeti anlamlı sorulamayanlar
  const put6 = (kind, value, item) => practice[kind].push({ ...item, v: value });
  const noun = segments => {
    const core = segments.filter(s => !s.prefix && !s.suffix);
    return core.length === 1 && core[0].tag === "N" && !core[0].flags.some(f => /^(PRON|DEM|REL|INTG|COND)$/.test(f)) ? core[0] : null;
  };
  for (const [ref, list] of morphology) {
    const place = ref.split(":").map(Number);
    list.forEach((segments, i) => {
      const core = noun(segments);
      const owner = stems.get(ref)[i].map(e => e.vocab).find(Boolean);
      const extras = segments.filter(s => s !== core);
      if (core && owner && extras.every(s => s.flags.includes("DET"))) {
        const form = simpleForm(ref, i);
        const has = flag => core.flags.includes(flag);
        const item = { w: owner, f: form, a: [...place, i + 1] };
        if (form) {
          const ending = /[\u064F\u064C]$/.test(form) ? "NOM" : /(\u064E|\u064B|\u064Bا)$/.test(form) ? "ACC" : /[\u0650\u064D]$/.test(form) ? "GEN" : "";
          if (ending && has(ending) && !/[MF][PD]$/.test(core.flags.find(f => /^[MF][PD]$/.test(f)) ?? "")) put6("hal", ending, item);
          if (!has("PN") && extras.length) put6("belirlilik", "belirli", item);
          if (!has("PN") && !extras.length && has("INDEF")) put6("belirlilik", "belirsiz", item);
          if (isNoun(owner) && !GENDERLESS.has(wordOf.get(owner).arabic) && !has("PN") && !has("ADJ") && !has("VN")) {
            if (core.flags.some(f => f === "M" || f === "MS")) put6("cins", "eril", item);
            if (core.flags.some(f => f === "F" || f === "FS")) put6("cins", "dişil", item);
          }
          if (has("ACT_PCPL")) put6("ortac", "yapan", item);
          if (has("PASS_PCPL")) put6("ortac", "yapılan", item);
        }
        // İki kelimelik yapılar: sıfat tamlaması ve isim tamlaması
        const nextSegments = list[i + 1];
        const second = nextSegments && noun(nextSegments);
        const secondOwner = nextSegments && stems.get(ref)[i + 1].map(e => e.vocab).find(Boolean);
        if (second && secondOwner && nextSegments.filter(s => s !== second).every(s => s.flags.includes("DET")) && !has("T") && !has("LOC")) {
          const other = simpleForm(ref, i + 1);
          const det = nextSegments.length > 1;
          const pair = { w: Math.max(0, [owner, secondOwner].sort((x, y) => (level.get(y) ?? 99) - (level.get(x) ?? 99))[0]), f: `${form} ${other}`, a: [...place, i + 1], n: 2 };
          const sameState = ["NOM", "ACC", "GEN"].some(c => has(c) && second.flags.includes(c)) && (extras.length > 0) === det;
          if (form && other && second.flags.includes("ADJ") && sameState && !has("ADJ") && !has("PN") && isNoun(owner) && !isNoun(secondOwner)) put6("ikili", "sıfat", pair);
          if (form && other && !second.flags.includes("ADJ") && second.flags.includes("GEN") && !extras.length && !has("INDEF") && !has("PN") && !has("ADJ") && isNoun(owner) && (det || second.flags.includes("PN"))) put6("ikili", "tamlama", pair);
        }
      }
      // لَا + fiil: yasak mı, olumsuz haber mi?
      if (segments.length === 1 && segments[0].tag === "P" && (segments[0].flags.includes("PRO") || segments[0].flags.includes("NEG")) && skeleton(segments[0].form) === skeleton("لا")) {
        const verbSegments = list[i + 1];
        const verb = verbSegments?.find(s => s.tag === "V");
        const verbOwner = verb && stems.get(ref)[i + 1].map(e => e.vocab).find(Boolean);
        const form = verbOwner && simpleForm(ref, i);
        const other = verbOwner && simpleForm(ref, i + 1);
        const bare = verbSegments?.every(s => !s.prefix && !s.flags.includes("EMPH") && (!s.suffix || s.flags.some(f => PERSON.test(f) && verb?.flags.includes(f))));
        if (form && other && bare && verb.flags.includes("IMPF") && verb.flags.some(f => /^2M[SP]$/.test(f))) {
          const value = segments[0].flags.includes("PRO") && verb.flags.includes("JUS") && /(وا|\u0652)$/.test(other) ? "yasak"
            : segments[0].flags.includes("NEG") && verb.flags.includes("IND") && /(ونَ|\u064F)$/.test(other) ? "olumsuz" : "";
          if (value) put6("yasak", value, { w: verbOwner, f: `${form} ${other}`, a: [...place, i + 1], n: 2 });
        }
      }
    });
  }
  const chosen = {};
  for (const [kind, items] of Object.entries(practice)) {
    chosen[kind] = [];
    // Bir kelimenin cinsiyeti korpusta tutarlı işaretlenmişse kullanılır (قَلْب bir yerde dişil işaretli gibi sapmalar elenir)
    const usual = id => items.filter(x => x.w === id && x.v === "dişil").length / items.filter(x => x.w === id).length;
    const steady = item => kind !== "cins" || (item.v === "dişil" ? usual(item.w) > 0.9 : usual(item.w) < 0.1);
    for (const value of new Set(items.map(x => x.v))) {
      const seenWords = new Set();
      const seenForms = new Set();
      // Önce erken öğrenilen kelimeler; her kelimeden ve her biçimden bir örnek
      const sorted = items.filter(x => x.v === value).sort((x, y) => (level.get(x.w) ?? 99) - (level.get(y.w) ?? 99));
      for (const item of sorted) {
        if (seenWords.has(item.w) || seenForms.has(item.f) || SKIP.has(item.f) || !steady(item)) continue;
        seenWords.add(item.w);
        seenForms.add(item.f);
        chosen[kind].push(item);
        if (seenWords.size === 24) break;
      }
    }
  }
  writeFileSync(join(GENERATED_DIR, "practice.ts"), toTs(
    "PRACTICE", `Record<"hal" | "belirlilik" | "cins" | "ortac" | "ikili" | "yasak", { w: number; f: string; a: [number, number, number]; v: string; n?: 2 }[]>`, chosen,
    "Gramer alıştırmaları için Kur'an'dan gerçek örnekler (w: kelime id, f: biçim, a: yer, v: doğru cevap, n: kelime sayısı)."), "utf8");

  // ── 7) Anlayabileceğin ayetler: kelimelerinin neredeyse tamamı kartlarda olan kısa ayetler ──
  const passages = [];
  const seenText = new Set();
  for (const [ref, list] of text) {
    if (list.length < 3 || list.length > 9) continue;
    const ids = stems.get(ref).flat().map(entry => entry.vocab);
    const plain = list.map(skeleton).join(" ");
    if (ids.filter(Boolean).length / ids.length < 0.85 || new Set(ids).size < 3 || seenText.has(plain)) continue;
    seenText.add(plain); // Rahmân suresindeki tekrar gibi aynı ayetler bir kez alınır
    passages.push([...ref.split(":").map(Number), ...ids]);
  }
  writeFileSync(join(GENERATED_DIR, "passages.ts"), toTs(
    "PASSAGES", "[surah: number, ayah: number, ...words: number[]][]", passages,
    "Kısa ve kartlarla anlaşılabilir ayetler: [sure, ayet, ...kelime kartları]; kartı olmayan kelime 0."), "utf8");

  // ── 8) Boşluk doldurma: kelimenin kendi örnek ayetindeki sırası ────────────
  const spots = {};
  for (const word of words) {
    const tokens = word.example_arabic.trim().split(/\s+/);
    const found = locate(simple.get(word.example_ref) ?? [], word.example_arabic);
    if (!found || tokens.length < 2 || found[1] - found[0] + 1 !== tokens.length) continue;
    const map = mapOf(word.example_ref);
    const at = tokens.findIndex((_, i) => stems.get(word.example_ref)[map[found[0] + i]].some(entry => entry.vocab === word.id));
    // Aynı kelime ayette ikinci kez geçiyorsa boşluk kendini ele verir
    if (at >= 0 && tokens.filter(t => skeleton(t) === skeleton(tokens[at])).length === 1) spots[word.id] = at;
  }
  writeFileSync(join(GENERATED_DIR, "exampleSpots.ts"), toTs(
    "EXAMPLE_SPOTS", "Record<number, number>", spots,
    "Kelime kartı → örnek ayette kaçıncı kelime olduğu (0'dan başlar); boşluk doldurma alıştırması için."), "utf8");

  // ── Özet ──────────────────────────────────────────────────────────────────
  const cardless = words.filter(word => !phrases.has(nfc(word.arabic)));
  console.log(`kelime kartı ${words.length}, ders ${lessons.length}, seslendirilebilen ifade ${phrases.size}, çekim örneği ${conjugation.length}`);
  for (const level of [1, 2, 3, 4]) {
    const last = lessons.findLastIndex(lesson => lesson.level === level);
    const count = lessons.slice(0, last + 1).reduce((sum, lesson) => sum + lesson.words.length, 0);
    console.log(`  ${level}. kademe sonu: ${count} kelime, kapsam %${milestones[count - 1]}`);
  }
  console.log(`hafız sesi olmayan kart: ${cardless.length} → ${cardless.map(w => w.arabic).join(", ")}`);
  if (missing.length) console.log(`ayette bulunamayan ${missing.length} ifade:\n  ${missing.join("\n  ")}`);
}
