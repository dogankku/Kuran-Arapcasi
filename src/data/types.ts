/** Gramer konuları ve ayet analizleri için zorluk. */
export type Level = 1 | 2 | 3;
/** Kelime kademeleri: 1 namaz sureleri, 2 en sık kelimeler, 3 kıssa ve hüküm, 4 derinleşme. */
export type WordLevel = 1 | 2 | 3 | 4;

export type Word = {
  id: number;
  arabic: string;
  transliteration: string;
  turkish_meaning: string;
  /** Fiillerde geniş/şimdiki zaman biçimi (o yapar). */
  muzari?: string;
  /** İsimlerde Kur'an'da geçen çoğul. */
  plural?: string;
  root: string | null;
  part_of_speech: string;
  memory_hint: string;
  /** Türkçeye geçmiş ama Kur'an'daki anlamı farklı olan kelimelerde uyarı. */
  warn?: string;
  grammar_note: string;
  example_arabic: string;
  example_turkish: string;
  /** "sure:ayet" */
  example_ref: string;
  /** public/art altındaki resmin adı */
  art?: string;
};

export type Answer = "known" | "hard" | "wrong";

export type WordProgress = {
  known: boolean;
  hard: boolean;
  correctCount: number;
  hardCount: number;
  wrongCount: number;
  lastAnswer: Answer | null;
  lastStudiedAt: string | null;
  nextReviewAt: string | null;
  interval: number;
  easeFactor: number;
  repetitions: number;
  /** Son yanlıştan bu yana kaç ayrı günde doğru bilindi. */
  goodDays?: number;
  /** En son doğru bilinen gün (YYYY-AA-GG, yerel saat). */
  lastGoodDay?: string;
};
export type ProgressMap = Record<number, WordProgress>;

export type GrammarExample = { ar: string; tr: string; ref: string; note?: string };
export type GrammarTable = {
  head: string[];
  rows: string[][];
  /** Arapça yazılan sütunlar */
  arabic: number[];
  /** Tablodan soru üretimi: [sorulan sütun, cevap sütunu, soru metni] */
  quiz?: [number, number, string];
};
export type GrammarTopic = {
  id: number;
  level: Level;
  title: string;
  description: string;
  memory_hint: string;
  example_arabic: string;
  example_turkish: string;
  example_ref: string;
  examples: GrammarExample[];
  table?: GrammarTable;
  /** Sık yapılan hata */
  pitfall?: string;
};

export type SentenceToken = { arabic: string; meaning: string; role: string; note: string };
export type SentenceAnalysis = {
  id: number;
  level: Level;
  title: string;
  arabic: string;
  turkish: string;
  pattern: string;
  explanation: string;
  tokens: SentenceToken[];
  ref?: string;
  /** Birden fazla ayetten oluşan örneklerde parçalar */
  parts?: { ref: string; ar: string }[];
};

export type SurahWord = {
  arabic: string;
  transliteration: string;
  meaning: string;
  role: string;
  root: string | null;
  note?: string;
};

export type SurahVerse = {
  number: number;
  arabic: string;
  turkish: string;
  words: SurahWord[];
};

export type Surah = {
  /** Mushaf sıra numarası */
  id: number;
  name: string;
  arabicName: string;
  turkishName: string;
  level: Level;
  theme: string;
  totalVerses: number;
  verses: SurahVerse[];
};

export type StreakData = {
  currentStreak: number;
  longestStreak: number;
  /** YYYY-AA-GG, yerel saat */
  lastStudyDate: string | null;
  todayCount: number;
};

export type MorphPattern = {
  id: number;
  pattern: string;
  patternArabic: string;
  name: string;
  description: string;
  examples: { arabic: string; transliteration: string; meaning: string; root: string }[];
};
