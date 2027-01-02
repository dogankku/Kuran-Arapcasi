"use client";
// Derste sesli okuma: "Ben okuyayım" denetimini ders içinde kullanır ve sonucu hocaya bildirir.
import { useEffect, useMemo, useRef, useState } from "react";
import type { PronunciationErrorClass } from "@tilawa/core";
import type { SurahVerseRead } from "@/data/readingTypes";
import { LETTER_PAIRS, RecitePanel, useRecitation } from "@/components/hatim/ReciteMode";

export type Recited = {
  /** Okunan ayetler ve içlerinden kelime hatası olanlar */
  read: number[];
  wrong: number[];
  /** Karışmış olabilecek harf ikilileri ve dikkat edilecek tecvid kuralları */
  letters: [string, string][];
  rules: string[];
};
const RULES: Partial<Record<PronunciationErrorClass, string>> = { qalqalah: "Kalkale", tafkheem: "Kalın", madd_natural: "Med-i tabii" };

export default function ReciteLesson({ surah, verses, onResult, onClose }: {
  surah: number;
  verses: SurahVerseRead[];
  onResult: (result: Recited) => void;
  onClose: () => void;
}) {
  const list = useMemo(() => verses.map(v => ({ n: v.n, words: v.words.map(text => ({ text, lemmas: [], parts: "" })) })), [verses]);
  const [last, setLast] = useState(1);
  const rec = useRecitation({ surahNum: surah, verses: list, onVerseChange: setLast });
  const told = useRef(false);
  useEffect(() => {
    if (rec.status === "listening") told.current = false;
    if (rec.status !== "done" || told.current) return;
    told.current = true;
    const kinds = [...new Set(rec.notes.map(n => n.errorClass as PronunciationErrorClass))];
    onResult({
      read: Array.from({ length: last }, (_, i) => i + 1),
      wrong: [...new Set(rec.mistakes.map(m => m.location.ayah))].filter(n => n <= last),
      letters: kinds.map(k => LETTER_PAIRS[k]).filter((p): p is [string, string] => !!p),
      rules: kinds.map(k => RULES[k]).filter((r): r is string => !!r),
    });
  }, [rec.status, rec.mistakes, rec.notes, last, onResult]);
  return (
    <RecitePanel rec={rec} currentVerse={1} onClose={onClose} closeLabel="Kapat"
      onJump={n => document.querySelector(`[data-word-key="${n}-0"]`)?.scrollIntoView({ block: "center", behavior: "smooth" })} />
  );
}
