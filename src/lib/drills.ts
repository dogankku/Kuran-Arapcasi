// Alıştırma üretimi: dersler, kelimeler, gramer ve ayetler; zorlanılan konular ve zayıf beceriler için hedefli sorular.
import type { GrammarTopic, ProgressMap, SentenceAnalysis, Word } from "@/data/types";
import type { ReadingLesson } from "@/data/readingTypes";
import { READING } from "@/data/reading";
import { grammarTopics } from "@/data/grammar";
import { sentenceAnalyses } from "@/data/sentences";
import { surahs } from "@/data/surahs";
import { CONJUGATION } from "@/data/generated/conjugation";
import { PRACTICE } from "@/data/generated/practice";
import { isStudied, orderedWords, wordById } from "@/lib/learning";
import { ayahUrl, recitationOf, wordUrl, type WordPlace } from "@/lib/audio";
import { buildQuestion, choiceQuestion, clash, distractorWords, shuffle, unique, type Question, type QuizMode } from "@/lib/quiz";
import { confusionKey, type Confusion, type Habits, type Skill } from "@/lib/habits";
import { personLabel } from "@/lib/morph";
import {
  READING_ORDER, grammarById, lessonById, lessonLabel, letterByChar, letterLabel, sentenceById,
  type Mistake, type Step, type TutorState,
} from "@/lib/tutor";

export type Drill = {
  id: string;
  /** Hangi beceriyi ölçtüğü: öğrenci takibi buna göre tutulur */
  skill: Skill;
  /**
   * "diz": kelimeler ayetteki sırasıyla dizilir; cevap, boşlukla birleştirilmiş hâlidir.
   * "esle": kart resimleri kelimeleriyle eşleştirilir; tek bir kelimeye ait olmadığı için eksik listesine yazılmaz.
   */
  kind?: "diz" | "esle";
  /** Eşleştirilecek kelimeler */
  pairs?: number[];
  /** Kelimenin hafıza çapasından sorulan soru: kartın resmi ya da anahtar sözü gösterilir */
  cue?: "resim" | "soz";
  prompt: string;
  /** Büyük gösterilecek metin */
  text?: string;
  textArabic?: boolean;
  /** Metnin altındaki Türkçe ipucu */
  hint?: string;
  /** Metinde boş gösterilecek kelimenin sırası */
  blank?: number;
  /** Dinletilecek kayıtlar */
  audio?: string[];
  /** Cevaptan sonra dinletilecek kayıtlar (soruda cevabı ele verecekse) */
  after?: string[];
  options: string[];
  optionsArabic?: boolean;
  answer: string;
  /** Seçenek → ait olduğu harf, kelime ya da kural: yanlış seçilirse hangi ikisinin karıştığı anlaşılır */
  owners?: Record<string, string>;
  explain?: string;
  /** Cevaptan sonra gösterilecek Arapça (açıklamanın içinde karışmasın diye ayrı) */
  explainArabic?: string;
  mistakeKey: string;
  mistakeLabel: string;
  wordId?: number;
};

const wordAudio = (place: WordPlace | null | undefined): string[] | undefined => (place ? [wordUrl(place)] : undefined);

/** Doğru cevapla anlamı örtüşen seçenek ("hakkında, -den" yanında "-den") konmaz. */
function options(correct: string, pool: string[], count = 4): string[] {
  return shuffle([correct, ...shuffle(unique(pool.filter(x => x && x !== correct && !clash(x, correct)))).slice(0, count - 1)]);
}
/** Karıştırılan seçenekler öne, kalanlar arkaya: her soruda en az bir zor çeldirici bulunur. */
function optionsWith(correct: string, hard: string[], rest: string[], count = 4): string[] {
  const fits = (x: string) => x !== correct && !clash(x, correct);
  const picked = unique([...shuffle(hard.filter(fits)).slice(0, count - 1), ...shuffle(rest.filter(fits))]).slice(0, count - 1);
  return shuffle([correct, ...picked]);
}

// ─── Okuma dersleri ─────────────────────────────────────────────────────────

/** Şekil ya da ses olarak karıştırılan harf grupları */
const CONFUSABLE: string[][] = [
  ["ب", "ت", "ث", "ن", "ي"], ["ج", "ح", "خ"], ["د", "ذ"], ["ر", "ز"], ["س", "ش"], ["ص", "ض"],
  ["ط", "ظ"], ["ع", "غ"], ["ف", "ق"], ["ك", "ل"], ["س", "ث", "ص"], ["ح", "ه"], ["ك", "ق"], ["ز", "ذ", "ظ"], ["ء", "ع"],
];
function confusablesOf(char: string): string[] {
  return unique(CONFUSABLE.filter(g => g.includes(char)).flat().filter(c => c !== char && letterByChar[c]));
}
function firstLetter(arabic: string): string {
  const char = arabic.replace(/[\u064B-\u0670\u06D6-\u06ED]/g, "").replace(/^ٱ/, "ا")[0];
  return "أإآا".includes(char) ? "ا" : char;
}

const LETTER_NAMES = Object.fromEntries(READING.letters.map(l => [letterLabel(l), l.char]));
const LETTER_CHARS = Object.fromEntries(READING.letters.map(l => [l.char, l.char]));

/** Bir harfin soruları: adı, şekli ve (kaydı varsa) sesi. `close` verilirse seçeneklere önce onlar konur. */
function letterDrills(char: string, prefix: string, close = confusablesOf(char)): Drill[] {
  const letter = letterByChar[char];
  if (!letter) return [];
  const names = Object.keys(LETTER_NAMES);
  const chars = Object.keys(LETTER_CHARS);
  const common = { mistakeKey: `letter:${char}`, mistakeLabel: `${char} harfi (${letter.name})` };
  const out: Drill[] = [
    {
      ...common, id: `${prefix}:name:${char}`, skill: "harf", prompt: "Bu harfin adı ne?", text: char, textArabic: true,
      options: optionsWith(letterLabel(letter), close.map(c => letterLabel(letterByChar[c])), names), answer: letterLabel(letter),
      owners: LETTER_NAMES, explain: letter.tip,
    },
    {
      ...common, id: `${prefix}:char:${char}`, skill: "harf", prompt: `Hangisi "${letter.name}" harfi?`,
      options: optionsWith(char, close, chars), optionsArabic: true, answer: char, owners: LETTER_CHARS, explain: letter.tip,
    },
  ];
  if (letter.example.audio && firstLetter(letter.example.ar) === char) {
    // Elif ile hemzenin sesi aynıdır; dinleme sorusunda yan yana gelmezler
    const silent = char === "ا" ? "ء" : char === "ء" ? "ا" : "";
    out.push({
      ...common, id: `${prefix}:listen:${char}`, skill: "dinleme", prompt: "Dinle: bu kelime hangi harfle başlıyor?",
      audio: wordAudio(letter.example.audio), options: optionsWith(char, close.filter(c => c !== silent), chars.filter(c => c !== silent)), optionsArabic: true, answer: char,
      owners: LETTER_CHARS, explain: `${letter.example.tr}: ${letter.name} ile başlar.`, explainArabic: letter.example.ar,
    });
  }
  return out;
}

function ruleDrill(lesson: ReadingLesson, item: NonNullable<ReadingLesson["items"]>[number], rules: string[]): Drill {
  return {
    id: `${lesson.id}:${item.ar}`, skill: "tecvid", prompt: "Bu örnekte hangi kural var?", text: item.ar, textArabic: true,
    audio: wordAudio(item.audio) ?? recitationOf(item.ar) ?? undefined,
    options: options(item.rule!, rules), answer: item.rule!, owners: Object.fromEntries(rules.map(r => [r, r])),
    explain: [item.tr, item.note].filter(Boolean).join(" · "),
    mistakeKey: `rule:${item.rule}`, mistakeLabel: `Kural: ${item.rule}`,
  };
}

export function lessonDrills(lesson: ReadingLesson): Drill[] {
  const out: Drill[] = [];
  if (lesson.kind === "letters" && lesson.letters) {
    // Tek harflik derste (hemze) karıştırılan harfler de sorulur
    const practice = lesson.letters.length >= 3 ? lesson.letters : unique([...lesson.letters, ...lesson.letters.flatMap(confusablesOf), "ا"]);
    return shuffle(practice.flatMap(char => letterDrills(char, lesson.id)));
  }
  if (lesson.kind === "rules" && lesson.items && lesson.rules) {
    return shuffle(lesson.items.filter(item => item.rule).map(item => ruleDrill(lesson, item, lesson.rules!))).slice(0, 12);
  }
  if ((lesson.kind === "syllables" || lesson.kind === "forms") && lesson.items) {
    const pool = lesson.items.map(i => i.tr);
    for (const item of lesson.items) {
      out.push({
        id: `${lesson.id}:${item.ar}`, skill: lesson.kind === "forms" ? "harf" : "okuma", prompt: "Nasıl okunur?", text: item.ar, textArabic: true,
        after: wordAudio(item.audio) ?? recitationOf(item.ar) ?? undefined, // soruda çalınsa cevabı ele verirdi
        options: options(item.tr, pool), answer: item.tr,
        explain: item.note, mistakeKey: `lesson:${lesson.id}`, mistakeLabel: lessonLabel(lesson.id),
      });
    }
    if (lesson.kind === "forms") {
      out.push({
        id: `${lesson.id}:noconnect`, skill: "harf", prompt: "Hangi harf kendinden sonraki harfe BAĞLANMAZ?",
        options: shuffle(["ر", "ب", "م", "ل"]), optionsArabic: true, answer: "ر",
        explain: "Elif, dal, zel, ra, ze ve vav kendinden sonrakine bağlanmaz.", mistakeKey: `lesson:${lesson.id}`, mistakeLabel: "Bitişik yazım",
      });
    }
    return shuffle(out).slice(0, 10);
  }
  if (lesson.kind === "surah" && lesson.verses && lesson.surah) {
    const { surah, verses } = lesson;
    const name = lesson.title.replace("Okuma pratiği: ", "");
    const pool = verses.flatMap(v => v.words);
    const spots = shuffle(verses.filter(v => v.words.length > 1).flatMap(v => v.words.map((word, i) => ({ verse: v, word, i }))));
    // Her ayetten en az bir kelime; kısa surelerde ikinci tur
    const first = verses.map(v => spots.find(s => s.verse === v)).filter((s): s is (typeof spots)[number] => !!s);
    const rest = spots.filter(s => !first.includes(s) && !first.some(f => f.word === s.word));
    for (const { verse, word, i } of [...first, ...rest.slice(0, Math.max(0, 6 - first.length))]) {
      out.push({
        id: `${lesson.id}:${verse.n}:${i}`, skill: "dinleme", prompt: `${verse.n}. ayet. Dinle: hangi kelimeyi duydun?`,
        audio: wordAudio([surah, verse.n, i + 1]), options: options(word, pool), optionsArabic: true, answer: word,
        mistakeKey: `ayah:${surah}:${verse.n}`, mistakeLabel: `${name} ${verse.n}. ayet`,
      });
    }
    const meanings = surahs.find(s => s.id === surah)?.verses;
    const orders = verses.map(v => orderDrill({
      id: `${lesson.id}:diz:${v.n}`, ar: v.words.join(" "), tr: meanings?.find(m => m.number === v.n)?.turkish ?? "",
      mistakeKey: `ayah:${surah}:${v.n}`, mistakeLabel: `${name} ${v.n}. ayet`, spoken: [ayahUrl(surah, v.n)],
    })).filter((d): d is Drill => !!d);
    return [...shuffle(out), ...shuffle(orders).slice(0, 2)];
  }
  return out;
}

// ─── Ayeti dizme ────────────────────────────────────────────────────────────

/** Kelimeleri karışık verilen kısa ayet; 3–7 kelimelik parçalarda üretilir. */
function orderDrill({ id, ar, tr, mistakeKey, mistakeLabel, spoken }: {
  id: string; ar: string; tr: string; mistakeKey: string; mistakeLabel: string;
  /** Verilirse ayet önce dinletilir: duyduğunu yazıda bulmak, okuma becerisini ölçer */
  spoken?: string[];
}): Drill | null {
  const tokens = ar.trim().split(/\s+/);
  if (tokens.length < 3 || tokens.length > 7 || new Set(tokens).size < 3) return null;
  let mixed = shuffle(tokens);
  for (let i = 0; i < 8 && mixed.join(" ") === tokens.join(" "); i++) mixed = shuffle(tokens);
  return {
    id, skill: spoken ? "okuma" : "ayet", kind: "diz", prompt: spoken ? "Dinle ve kelimeleri sırasıyla diz" : "Kelimeleri ayetteki sırasıyla diz",
    hint: tr || undefined, audio: spoken, after: spoken ? undefined : recitationOf(ar) ?? undefined, options: mixed, optionsArabic: true, answer: tokens.join(" "), mistakeKey, mistakeLabel,
  };
}
const wordOrderDrill = (w: Word): Drill | null => orderDrill({
  id: `diz:${w.id}`, ar: w.example_arabic, tr: w.example_turkish, mistakeKey: `word:${w.id}`, mistakeLabel: `${w.arabic} — ${w.turkish_meaning}`,
});

// ─── Kelimeler ──────────────────────────────────────────────────────────────

const MODE_SKILL: Record<QuizMode, Skill> = {
  meaning: "anlam", reverse: "hatirlama", cloze: "hatirlama", picture: "hatirlama", anchor: "hatirlama", listen: "dinleme", root: "gramer", kind: "gramer", read: "okuma",
};
/** Cevaptan önce kelimenin sesi çalınırsa cevap ele verilmiş olur */
const SILENT: QuizMode[] = ["reverse", "picture", "anchor", "kind", "root", "read"];

function toDrill(word: Word, q: Question, prefix: string): Drill {
  const recorded = recitationOf(word.arabic) ?? undefined;
  const silent = SILENT.includes(q.mode);
  return {
    id: `${prefix}:${q.mode}:${word.id}`, skill: MODE_SKILL[q.mode], prompt: q.prompt,
    text: q.question || undefined, textArabic: q.questionArabic, hint: q.hint, blank: q.blank, cue: q.mode === "picture" ? "resim" : q.mode === "anchor" ? "soz" : undefined,
    audio: silent || q.mode === "cloze" ? undefined : recorded,
    after: q.mode === "cloze" ? recitationOf(word.example_arabic) ?? recorded : silent ? recorded : undefined,
    options: q.options, optionsArabic: q.optionsArabic, answer: q.answer,
    owners: Object.fromEntries(Object.entries(q.owners).map(([option, id]) => [option, String(id)])),
    explain: `${word.transliteration} = ${word.turkish_meaning}.`, explainArabic: word.arabic,
    // Okunuş sorusu kelimenin anlamını ölçmez: kelimenin tekrar takvimine yazılmaz
    ...(q.mode === "read" ? { mistakeKey: `okunus:${word.id}`, mistakeLabel: `Okunuşu: ${word.arabic} (${word.transliteration})` }
      : { mistakeKey: `word:${word.id}`, mistakeLabel: `${word.arabic} — ${word.turkish_meaning}`, wordId: word.id }),
  };
}

export function wordDrill(word: Word, mode: QuizMode, prefix: string): Drill | null {
  if (mode === "listen" && !recitationOf(word.arabic)) return null;
  const q = buildQuestion(word, mode);
  return q && toDrill(word, q, prefix);
}

/** Beceri → soru ağırlığı: zayıf beceriden daha çok, güçlü olandan daha az sorulur. */
export type Weights = Partial<Record<Skill, number>>;

/**
 * Kelime ne kadar yerleştiyse soru o kadar zorlaşır: önce tanıma ve çapadan hatırlama, sonra çapasız hatırlama ve ayette kullanma.
 * Çapa iskeledir; kelime oturunca sorulardan çekilir.
 */
function pickMode(repetitions: number, weights: Weights): QuizMode[] {
  const base: [QuizMode, number][] = repetitions <= 1 ? [["meaning", 3], ["picture", 1.2], ["anchor", 1], ["listen", 1], ["reverse", 1]]
    : repetitions <= 3 ? [["meaning", 1.2], ["reverse", 2], ["listen", 1.5], ["cloze", 1.5], ["anchor", 0.5]]
    : [["meaning", 0.5], ["reverse", 2], ["listen", 1.5], ["cloze", 2.5]];
  // Ağırlıklı rastgele sıralama: ilk uygun tür kullanılır
  return base.map(([mode, w]) => ({ mode, key: Math.random() ** (1 / (w * (weights[MODE_SKILL[mode]] ?? 1))) })).sort((a, b) => b.key - a.key).map(x => x.mode);
}
function adaptiveDrill(word: Word, repetitions: number, weights: Weights, prefix: string): Drill | null {
  for (const mode of pickMode(repetitions, weights)) {
    const d = wordDrill(word, mode, prefix);
    if (d) return d;
  }
  return wordDrill(word, "meaning", prefix);
}

/** Kartların resimlerini kelimelerle eşleştirme; en çok beşerli öbekler hâlinde. */
export function matchDrills(list: Word[], prefix: string): Drill[] {
  const mixed = shuffle(list);
  const boards = Math.ceil(mixed.length / 5);
  const size = Math.ceil(mixed.length / boards);
  return Array.from({ length: boards }, (_, i) => mixed.slice(i * size, (i + 1) * size)).filter(part => part.length >= 3).map((part): Drill => ({
    id: `${prefix}:esle:${part.map(w => w.id).join("-")}`, skill: "hatirlama", kind: "esle", pairs: part.map(w => w.id),
    prompt: "Her resmi kelimesiyle eşleştir", options: [], answer: "eşleşti", mistakeKey: "", mistakeLabel: "",
  }));
}

/** Yeni ders: önce resim–kelime eşleştirme, sonra her kelime anlamıyla ve başka bir yoldan; sonda kelimelerden biriyle bir ayet dizilir. */
export function newWordDrills(list: Word[], weights: Weights = {}): Drill[] {
  const first = [...matchDrills(list, "yeni"), ...shuffle(list).map(w => wordDrill(w, "meaning", "yeni"))];
  const turn: QuizMode[] = ["reverse", "listen", "cloze", "anchor"];
  const strong = (Object.entries(weights) as [Skill, number][]).filter(([, w]) => w > 1).map(([s]) => s);
  const order = [...turn].sort((a, b) => Number(strong.includes(MODE_SKILL[b])) - Number(strong.includes(MODE_SKILL[a])));
  const second = shuffle(list).map((w, i) => {
    const wanted = strong.length && i % 2 === 0 ? order[0] : turn[i % turn.length];
    return wordDrill(w, wanted, "yeni") ?? wordDrill(w, "reverse", "yeni");
  });
  const sentence = shuffle(list).map(wordOrderDrill).find(Boolean) ?? null;
  return [...first, ...second, sentence].filter((d): d is Drill => !!d);
}

/** Çapası tazelenen kelimeler: önce resminden, sonra anlamından, sonra çapasız hatırlama */
export function anchorDrills(list: Word[]): Drill[] {
  return (["picture", "meaning", "reverse"] as const).flatMap(mode => shuffle(list).map(w => wordDrill(w, mode, "capa"))).filter((d): d is Drill => !!d);
}

/** Tekrar: her kelime bir kez; soru türü kelimenin yerine ve öğrencinin zayıf becerisine göre seçilir. */
export function reviewDrills(list: Word[], progress: ProgressMap = {}, weights: Weights = {}, gentle = false): Drill[] {
  return shuffle(list)
    .map(w => (gentle ? wordDrill(w, "meaning", "tekrar") : adaptiveDrill(w, progress[w.id]?.repetitions ?? 0, weights, "tekrar")))
    .filter((d): d is Drill => !!d);
}

// ─── Gramer: tablolardan, gerçek çekimlerden ve örnek ayetlerden sorular ────
const ENDING: Record<string, string> = { "\u064F": "merfû (ötreli)", "\u064E": "mansup (üstünlü)", "\u0652": "meczum (sükunlu)" };
type Form = (typeof CONJUGATION)[number];
const conjugated = (accept: (f: Form) => boolean) => shuffle(CONJUGATION.filter(f => accept(f) && !(f.t === "muzari" && /نَّ$/.test(f.f)))).slice(0, 5); // pekiştirmeli ـنَّ ayrı konudur

type Kind = keyof typeof PRACTICE;
const KIND_OF: Record<string, string> = { isim: "isim", "özel isim": "isim", "sıfat": "isim", fiil: "fiil", "harf-i cer": "harf", "bağlaç": "harf" };
/** Gerçek Kur'an kelimeleriyle sınıflama soruları: her cevaptan dengeli sayıda. */
function practiceDrills(topic: GrammarTopic, kind: Kind, prompt: string, labels: Record<string, string>, why: Record<string, string>): Drill[] {
  const values = Object.keys(labels);
  const each = Math.ceil(6 / values.length);
  return shuffle(values.flatMap(v => shuffle(PRACTICE[kind].filter(x => x.v === v)).slice(0, each))).map((x): Drill => {
    const word = wordById.get(x.w)!;
    return {
      id: `g:${topic.id}:${kind}:${x.f}`, skill: "gramer", prompt, text: x.f, textArabic: true,
      audio: Array.from({ length: x.n ?? 1 }, (_, i) => wordUrl([x.a[0], x.a[1], x.a[2] + i])),
      options: values.map(v => labels[v]), answer: labels[x.v],
      explain: `${why[x.v] ?? ""} ${x.n ? "" : `${word.transliteration}: ${word.turkish_meaning} `}(${x.a[0]}:${x.a[1]})`.trim(),
      mistakeKey: `grammar:${topic.id}`, mistakeLabel: `Gramer: ${topic.title}`,
    };
  });
}

function conjugationDrills(topic: GrammarTopic, prefix: string): Drill[] {
  const common = { skill: "gramer" as const, mistakeKey: `grammar:${topic.id}`, mistakeLabel: `Gramer: ${topic.title}` };
  const from = (f: Form) => {
    const w = wordById.get(f.w)!;
    return { explain: `Sözlükteki biçimi ${w.transliteration}: ${w.turkish_meaning} (${f.a[0]}:${f.a[1]}).`, explainArabic: w.arabic, audio: wordAudio(f.a) };
  };
  const person = (forms: Form[], clash: (p: string) => string[]) => forms.map((f): Drill => {
    const people = unique(CONJUGATION.filter(x => x.t === f.t).map(x => x.p)).filter(p => p !== f.p && !clash(f.p).includes(p));
    return {
      ...common, ...from(f), id: `${prefix}:kisi:${f.f}`, prompt: "Bu fiilin öznesi kim?", text: f.f, textArabic: true,
      options: options(personLabel(f.p), people.map(personLabel)), answer: personLabel(f.p),
    };
  });
  const choice = (forms: Form[], prompt: string, list: string[], answer: (f: Form) => string) => forms.map((f): Drill => ({
    ...common, ...from(f), id: `${prefix}:${prompt}:${f.f}`, prompt, text: f.f, textArabic: true, options: list, answer: answer(f),
  }));
  // تَفْعَلُ hem "sen" hem "o (dişil)" olduğundan ikisi aynı soruda seçenek olmaz
  const present = (p: string) => (p === "2MS" ? ["3FS"] : p === "3FS" ? ["2MS"] : []);
  const pairing = () => practiceDrills(topic, "ikili", "Bu iki kelime nasıl bağlanmış?",
    { tamlama: "isim tamlaması (-nın …-sı)", "sıfat": "sıfat (nasıl bir …)" },
    { tamlama: "Birinci kelimede ال ve tenvin yok, ikinci esreli: isim tamlaması.", "sıfat": "İkisi de aynı hâlde, ikisi de belirli ya da ikisi de belirsiz: isim + sıfat." });
  switch (topic.id) {
    case 1: return shuffle(orderedWords.slice(0, 120).filter(w => w.part_of_speech in KIND_OF)).sort((a, b) => a.part_of_speech.localeCompare(b.part_of_speech))
      .filter((w, i, all) => all.filter(x => KIND_OF[x.part_of_speech] === KIND_OF[w.part_of_speech]).indexOf(w) < 2)
      .map((w): Drill => ({ ...common, id: `${prefix}:tur:${w.id}`, prompt: "İsim mi, fiil mi, harf mi?", text: w.arabic, textArabic: true, audio: recitationOf(w.arabic) ?? undefined,
        options: ["isim", "fiil", "harf"], answer: KIND_OF[w.part_of_speech], explain: `${w.transliteration}: ${w.turkish_meaning} (${w.part_of_speech}).` }));
    case 2: return practiceDrills(topic, "hal", "Bu isim hangi hâlde?", { NOM: "merfû (ötreli)", ACC: "mansup (üstünlü)", GEN: "mecrur (esreli)" }, {});
    case 5: return practiceDrills(topic, "belirlilik", "Belirli mi, belirsiz mi?", { belirli: "belirli (bilinen o …)", belirsiz: "belirsiz (bir …)" },
      { belirli: "ال almış, tenvini yok.", belirsiz: "ال yok, tenvinli." });
    case 6: case 7: return pairing();
    case 21: return practiceDrills(topic, "cins", "Eril mi, dişil mi?", { eril: "eril", "dişil": "dişil" }, {});
    case 26: return practiceDrills(topic, "ortac", "Yapan mı, yapılan mı?", { yapan: "yapan (ism-i fâil)", "yapılan": "yapılan (ism-i mef'ûl)" }, {});
    case 34: return practiceDrills(topic, "yasak", "Yasak mı, olumsuz haber mi?", { yasak: "yasak (yapma!)", olumsuz: "haber (yapmazsın)" },
      { yasak: "Fiilin sonu düşmüş ya da sakin: yasak.", olumsuz: "Fiilin sonu duruyor (ötre ya da ـونَ): haber." });
    case 3: return choice(conjugated(f => !f.m && !f.e && /^(3MS|3MP|1P|2MS|2MP)$/.test(f.p)), "Bu fiil hangi biçimde?", ["mâzî (yaptı)", "muzari (yapar)", "emir (yap)"],
      f => f.t === "mazi" ? "mâzî (yaptı)" : f.t === "muzari" ? "muzari (yapar)" : "emir (yap)");
    case 9: return person(conjugated(f => f.t === "mazi" && !f.e), () => []);
    case 10: return person(conjugated(f => f.t === "muzari" && !f.m && !f.e), present);
    case 15: return person(conjugated(f => f.t === "emir"), () => []);
    case 29: return choice(conjugated(f => f.t !== "emir" && !f.m && f.p === "3MS"), "Etken mi, edilgen mi?", ["etken (yapan belli)", "edilgen (yapılan)"],
      f => (f.e ? "edilgen (yapılan)" : "etken (yapan belli)"));
    case 33: return choice(conjugated(f => f.t === "muzari" && !f.e && /^(3MS|3FS|2MS|1S|1P)$/.test(f.p) && f.f.slice(-1) in ENDING
      && ENDING[f.f.slice(-1)].startsWith(f.m === "nasb" ? "mansup" : f.m === "cezm" ? "meczum" : "merfû")), "Bu muzari hangi hâlde?", Object.values(ENDING), f => ENDING[f.f.slice(-1)]);
    default: return [];
  }
}

export function grammarDrills(topic: GrammarTopic): Drill[] {
  const common = { skill: "gramer" as const, mistakeKey: `grammar:${topic.id}`, mistakeLabel: `Gramer: ${topic.title}` };
  const prefix = `g:${topic.id}`;
  const out: Drill[] = [];

  const table = topic.table;
  if (table?.quiz) {
    const [ask, answer, prompt] = table.quiz;
    const column = table.rows.map(r => r[answer]);
    const rows = table.rows.filter(r => r[ask] && r[answer] && table.rows.filter(x => x[ask] === r[ask]).length === 1);
    for (const row of shuffle(rows).slice(0, 4)) {
      out.push({
        ...common, id: `${prefix}:tablo:${row[ask]}`, prompt, text: row[ask], textArabic: table.arabic.includes(ask),
        options: options(row[answer], column), optionsArabic: table.arabic.includes(answer), answer: row[answer],
        explain: table.head.map((h, i) => (i === ask || i === answer || table.arabic.includes(i) ? "" : `${h}: ${row[i]}`)).filter(Boolean).join(" · ") || undefined,
        explainArabic: table.arabic.includes(answer) ? row[answer] : table.arabic.includes(ask) ? row[ask] : undefined,
      });
    }
  }
  out.push(...conjugationDrills(topic, prefix));

  // Örnek ayetler: anlam, önce aynı konunun diğer örnekleriyle karıştırılır
  const meanings = topic.examples.map(e => e.tr);
  const elsewhere = grammarTopics.filter(g => g.id !== topic.id && g.level <= topic.level).flatMap(g => g.examples.map(e => e.tr));
  for (const example of shuffle(topic.examples).slice(0, out.length ? 2 : 4)) {
    out.push({
      ...common, id: `${prefix}:ornek:${example.ar}`, prompt: "Bu ifadenin anlamı hangisi?", text: example.ar, textArabic: true,
      audio: recitationOf(example.ar) ?? undefined,
      options: optionsWith(example.tr, meanings, elsewhere), answer: example.tr, explain: example.note ?? topic.memory_hint,
    });
  }
  return out.slice(0, 9);
}

// ─── Ayet analizi ───────────────────────────────────────────────────────────

export function sentenceDrills(s: SentenceAnalysis): Drill[] {
  const common = { skill: "ayet" as const, mistakeKey: `sentence:${s.id}`, mistakeLabel: `Ayet: ${s.title}` };
  const own = s.tokens.map(t => t.meaning);
  const elsewhere = sentenceAnalyses.filter(x => x.id !== s.id).flatMap(x => x.tokens.map(t => t.meaning));
  const tokens = s.tokens.filter((t, i) => s.tokens.findIndex(x => x.arabic === t.arabic) === i);
  const out = shuffle(tokens).slice(0, 4).map((t): Drill => ({
    ...common, id: `s:${s.id}:${t.arabic}`, prompt: "Bu kelimenin ayetteki anlamı?", text: t.arabic, textArabic: true,
    audio: recitationOf(t.arabic) ?? undefined,
    options: optionsWith(t.meaning, own, elsewhere), answer: t.meaning, explain: [t.role, t.note].filter(Boolean).join(" · "),
  }));
  out.push({
    ...common, id: `s:${s.id}:hepsi`, prompt: "Ayetin anlamı hangisi?", text: s.arabic, textArabic: true, audio: sentenceAudio(s) ?? undefined,
    options: options(s.turkish, sentenceAnalyses.filter(x => x.id !== s.id && x.level <= s.level + 1).map(x => x.turkish), 3), answer: s.turkish, explain: s.explanation,
  });
  const order = orderDrill({ id: `s:${s.id}:diz`, ar: s.arabic, tr: s.turkish, mistakeKey: common.mistakeKey, mistakeLabel: common.mistakeLabel });
  return order ? [...out, order] : out;
}

export function sentenceAudio(s: SentenceAnalysis): string[] | null {
  const lists = (s.parts ?? [{ ar: s.arabic }]).map(p => recitationOf(p.ar));
  return lists.every((l): l is string[] => !!l) ? lists.flat() : null;
}

export function stepDrills(step: Step, wordIds = step.wordIds, weights: Weights = {}): Drill[] {
  if (step.kind === "reading" && step.lessonId) return lessonDrills(lessonById[step.lessonId]);
  if (step.kind === "words" && wordIds) return newWordDrills(wordIds.map(id => wordById.get(id)).filter((w): w is Word => !!w), weights);
  if (step.kind === "grammar") return grammarDrills(grammarById.get(step.grammarId!)!);
  return sentenceDrills(sentenceById.get(step.sentenceId!)!);
}

// ─── Zorlanılan konular ─────────────────────────────────────────────────────

/** Eksik listesinden hedefli alıştırma üretir; karşılığı kalmamış eski kayıtlar boş döner. */
export function drillsForMistakes(keys: string[], limit = 12): Drill[] {
  const out: Drill[] = [];
  for (const key of keys) {
    const [type, a] = key.split(":");
    if (type === "letter") out.push(...letterDrills(a, "eksik"));
    else if (type === "rule" || type === "ayah") {
      const lesson = type === "ayah" ? lessonById[`P${a}`] : READING.lessons.find(l => l.rules?.includes(a));
      if (lesson) out.push(...lessonDrills(lesson).filter(d => d.mistakeKey === key));
    } else if (type === "lesson" && lessonById[a]) out.push(...lessonDrills(lessonById[a]).slice(0, 4));
    else if (type === "okunus" && wordById.has(Number(a))) out.push(wordDrill(wordById.get(Number(a))!, "read", "eksik")!);
    else if (type === "word" && wordById.has(Number(a))) {
      const word = wordById.get(Number(a))!;
      out.push(...[wordDrill(word, "meaning", "eksik"), wordDrill(word, "reverse", "eksik")].filter((d): d is Drill => !!d));
    } else if (type === "grammar" && grammarById.has(Number(a))) out.push(...grammarDrills(grammarById.get(Number(a))!).slice(0, 4));
    else if (type === "sentence" && sentenceById.has(Number(a))) out.push(...sentenceDrills(sentenceById.get(Number(a))!).slice(0, 3));
  }
  return shuffle(out).slice(0, limit);
}

/**
 * Eksik sorulabilir mi? Henüz işlenmemiş dersin konusu tekrar edilmez (önce öğretilir),
 * verisi değişmiş eski kayıtlar atlanır. Ana ekranda sık çağrıldığı için soru üretmeden bakar.
 */
function canPractise(state: TutorState, key: string): boolean {
  const [type, a, b] = key.split(":");
  const lessonDone = (find: (l: ReadingLesson) => boolean) => { const l = READING.lessons.find(find); return !!l && !!state.done[`r:${l.id}`]; };
  switch (type) {
    case "lesson": return !!lessonById[a] && !!state.done[`r:${a}`];
    case "letter": return lessonDone(l => l.kind === "letters" && !!l.letters?.includes(a));
    case "rule": return lessonDone(l => l.kind === "rules" && !!l.rules?.includes(a));
    case "ayah": return !!state.done[`r:P${a}`] && (lessonById[`P${a}`]?.verses?.find(v => v.n === Number(b))?.words.length ?? 0) > 1;
    // Bunlar soruldukları anda işlenmiş sayılır
    case "word": case "okunus": return wordById.has(Number(a));
    case "grammar": return grammarById.has(Number(a));
    case "sentence": return sentenceById.has(Number(a));
    default: return false;
  }
}
export function studiedMistakes(state: TutorState): Mistake[] {
  return Object.values(state.mistakes)
    .filter(m => canPractise(state, m.key))
    .sort((a, b) => b.count - a.count || b.last.localeCompare(a.last));
}

/** Yanlış yapılan soru birkaç soru sonra başka bir yoldan yeniden sorulur; kelimede ikinci deneme çapadan, üçüncüsü çapasızdır. */
export function retryOf(drill: Drill, attempt = 1): Drill {
  const again = (d: Drill): Drill => ({ ...d, id: `${d.id}:yine${Math.random().toString(36).slice(2, 6)}` });
  if (drill.wordId) {
    const word = wordById.get(drill.wordId)!;
    const other = wordDrill(word, attempt === 1 && !drill.cue ? "picture" : drill.skill === "anlam" ? "reverse" : "meaning", "yine");
    if (other) return again(other);
  }
  const [type, char] = drill.mistakeKey.split(":");
  if (type === "letter") {
    const other = shuffle(letterDrills(char, "yine").filter(d => d.prompt !== drill.prompt))[0];
    if (other) return again(other);
  }
  return again({ ...drill, options: drill.kind === "diz" ? [...drill.options].reverse() : shuffle(drill.options) });
}

// ─── Karıştırılanlar ────────────────────────────────────────────────────────

const CONFUSION_KIND: Record<string, Confusion["kind"]> = { letter: "harf", word: "kelime", rule: "kural" };

/** Yanlış cevapta hangi ikisinin karıştığı; doğru cevapta, eskiden karıştırılan seçeneğin doğru elenmesi. */
export function confusionOf(drill: Drill, correct: boolean, picked: string, habits: Habits): Pick<Confusion, "kind" | "a" | "b"> | null {
  const at = drill.mistakeKey.indexOf(":");
  const kind = CONFUSION_KIND[drill.mistakeKey.slice(0, at)];
  if (!kind || !drill.owners) return null;
  const a = drill.mistakeKey.slice(at + 1);
  const pair = (b: string | undefined) => (b && b !== a ? { kind, a, b } : null);
  if (!correct) return pair(drill.owners[picked]);
  return drill.options.map(o => pair(drill.owners![o])).find(c => c && habits.confusions[confusionKey(c)]) ?? null;
}

const ruleLesson = (a: string, b: string) => READING.lessons.find(l => l.rules?.includes(a) && l.rules.includes(b));

/** Kayıttaki çift hâlâ karşılaştırılabiliyor mu? (veriler değişmiş olabilir) */
export function canContrast(c: Confusion): boolean {
  if (c.kind === "harf") return !!letterByChar[c.a] && !!letterByChar[c.b];
  if (c.kind === "kelime") return wordById.has(Number(c.a)) && wordById.has(Number(c.b));
  return !!ruleLesson(c.a, c.b);
}

/** Karıştırılan ikili yan yana sorulur: doğru cevabın yanında hep öteki durur. */
export function contrastDrills(pairs: Confusion[]): Drill[] {
  const out: Drill[] = [];
  for (const pair of pairs.filter(canContrast)) {
    for (const [own, other] of [[pair.a, pair.b], [pair.b, pair.a]]) {
      if (pair.kind === "harf") out.push(...letterDrills(own, `cift:${other}`, [other]));
      else if (pair.kind === "kelime") {
        const word = wordById.get(Number(own))!, rival = wordById.get(Number(other))!;
        const fits = (w: Word) => w.id !== rival.id && !clash(w.turkish_meaning, rival.turkish_meaning);
        for (const mode of ["meaning", "reverse"] as const) {
          if (clash(word.turkish_meaning, rival.turkish_meaning) && mode === "meaning") continue;
          out.push(toDrill(word, choiceQuestion(word, [rival, ...distractorWords(word, 6).filter(fits).slice(0, 2)], mode), `cift:${other}`));
        }
      } else {
        const lesson = ruleLesson(own, other)!;
        out.push(...shuffle(lesson.items!.filter(i => i.rule === own)).slice(0, 3).map(item => ruleDrill(lesson, item, [own, other])));
      }
    }
  }
  return shuffle(out).slice(0, 12);
}

// ─── Zayıf beceri çalışması ─────────────────────────────────────────────────

/** Bu beceri için yeterince işlenmiş konu var mı? (soru üretmeden bakar) */
export function canWorkOn(skill: Skill, state: TutorState, progress: ProgressMap): boolean {
  const done = (...kinds: ReadingLesson["kind"][]) => READING.lessons.some(l => kinds.includes(l.kind) && !!state.done[`r:${l.id}`]);
  const words = Object.values(progress).filter(isStudied).length >= 4;
  switch (skill) {
    case "harf": return done("letters", "forms");
    case "okuma": return done("syllables") || words;
    case "tecvid": return done("rules");
    case "dinleme": return done("letters", "surah") || words;
    case "gramer": return grammarTopics.some(g => !!state.done[`g:${g.id}`]);
    default: return words;
  }
}

/** Bir beceriye yönelik sorular; yalnız daha önce işlenmiş konulardan. */
export function skillDrills(skill: Skill, state: TutorState, progress: ProgressMap, limit = 8): Drill[] {
  const lessons = READING.lessons.filter(l => state.done[`r:${l.id}`]);
  const from = (...kinds: ReadingLesson["kind"][]) => lessons.filter(l => kinds.includes(l.kind)).flatMap(lessonDrills);
  // Önce en çok yanlış yapılan ve henüz yerleşmemiş kelimeler
  const weight = (w: Word) => progress[w.id].wrongCount + (progress[w.id].known ? 0 : 1) + Math.random();
  const studied = orderedWords.filter(w => isStudied(progress[w.id])).sort((a, b) => weight(b) - weight(a)).slice(0, limit * 2);
  const ask = (...modes: QuizMode[]) => studied.map((w, i) => wordDrill(w, modes[i % modes.length], "beceri")).filter((d): d is Drill => !!d);
  const pools: Record<Skill, () => Drill[]> = {
    harf: () => from("letters", "forms").filter(d => d.skill === "harf"),
    okuma: () => [...shuffle(from("syllables")).slice(0, limit), ...ask("read").slice(0, limit), ...shuffle(from("surah").filter(d => d.skill === "okuma")).slice(0, 3)],
    tecvid: () => from("rules"),
    anlam: () => ask("meaning"),
    hatirlama: () => ask("reverse", "cloze"),
    dinleme: () => [...ask("listen").slice(0, limit), ...shuffle(from("letters", "surah").filter(d => d.skill === "dinleme")).slice(0, 4)],
    gramer: () => shuffle(grammarTopics.filter(g => state.done[`g:${g.id}`])).slice(0, 4).flatMap(g => grammarDrills(g).slice(0, 4)),
    ayet: () => [
      ...shuffle(sentenceAnalyses.filter(s => state.done[`s:${s.id}`])).slice(0, 3).flatMap(s => shuffle(sentenceDrills(s)).slice(0, 3)),
      ...studied.map(wordOrderDrill).filter((d): d is Drill => !!d).slice(0, 4),
    ],
  };
  return shuffle(pools[skill]()).slice(0, limit);
}

// ─── Seviye testi ───────────────────────────────────────────────────────────

export const UNKNOWN = "Bilmiyorum";

/** Okuma soruları (derslerin sırasıyla) ve her kademeden birkaç kelime. */
export function placementDrills(wordCount = 10): { reading: Drill[]; words: Drill[] } {
  const order = (lesson: string) => READING_ORDER.indexOf(lesson);
  const reading = [...READING.placement].sort((a, b) => order(a.lesson) - order(b.lesson)).map((q): Drill => ({
    id: q.id, skill: lessonById[q.lesson]?.kind === "letters" ? "harf" : lessonById[q.lesson]?.kind === "rules" ? "tecvid" : "okuma",
    prompt: q.q, text: q.ar || undefined, textArabic: true,
    options: [...shuffle(q.options), UNKNOWN], optionsArabic: false, answer: q.answer,
    mistakeKey: `lesson:${q.lesson}`, mistakeLabel: lessonLabel(q.lesson),
  }));
  const pool = orderedWords.slice(0, 400);
  const step = Math.floor(pool.length / wordCount);
  const words = Array.from({ length: wordCount }, (_, i) => pool[i * step + Math.floor(Math.random() * step)])
    .map(w => wordDrill(w, "meaning", "seviye")!)
    .map(d => ({ ...d, options: [...d.options.filter(o => o === d.answer), ...d.options.filter(o => o !== d.answer).slice(0, 2)] }))
    .map(d => ({ ...d, options: [...shuffle(d.options), UNKNOWN], audio: undefined }));
  return { reading, words };
}
