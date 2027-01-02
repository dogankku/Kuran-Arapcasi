"use client";
// Kelime kartları: önce yalnız Arapça, sonra cevap ve "ne kadar hatırladım" seçimi.
import { useEffect, useRef, useState } from "react";
import type { Answer, Word } from "@/data/types";
import { stopAudio } from "@/lib/audio";
import { Ar, Bar, Listen } from "@/components/ui";
import { WordDetail } from "@/components/learn/WordDetail";

export function CardDeck({ words, onAnswer, onFinish }: {
  words: Word[];
  /** ms: kartın görünmesinden cevabı açmaya kadar geçen süre */
  onAnswer: (id: number, answer: Answer, ms: number) => void;
  onFinish: (result: { known: number; hard: number; wrong: number }) => void;
}) {
  const [queue, setQueue] = useState(() => words.map(word => ({ word, again: false })));
  const [index, setIndex] = useState(0);
  const [open, setOpen] = useState(false);
  const [tally, setTally] = useState({ known: 0, hard: 0, wrong: 0 });
  const shownAt = useRef(Date.now());
  const thought = useRef(0);
  useEffect(() => stopAudio, []);
  useEffect(() => { shownAt.current = Date.now(); }, [index]);

  const current = queue[index];
  if (!current) return null;
  const { word, again } = current;

  const rate = (answer: Answer) => {
    stopAudio();
    const next = again ? tally : { ...tally, [answer]: tally[answer] + 1 };
    if (!again) {
      onAnswer(word.id, answer, thought.current);
      setTally(next);
    }
    const grown = answer === "wrong" && !again; // bilinmeyen kart aynı oturumda bir kez daha gelir
    if (grown) setQueue(q => [...q, { word, again: true }]);
    if (index + 1 >= queue.length && !grown) { onFinish(next); return; }
    setOpen(false);
    setIndex(index + 1);
    window.scrollTo({ top: 0 });
  };

  return (
    <div>
      <div className="flex items-center gap-3 mb-4">
        <div className="flex-1"><Bar value={(index / queue.length) * 100} label="Kart ilerlemesi" /></div>
        <span className="text-muted text-sm tabular-nums">{index + 1}/{queue.length}</span>
      </div>

      {!open ? (
        <>
          <div className="card-soft px-4 py-12 text-center">
            {again && <span className="tag tag-gold mb-3">Bir daha</span>}
            <Ar word className="block text-6xl sm:text-7xl">{word.arabic}</Ar>
            <div className="mt-5"><Listen text={word.arabic} /></div>
          </div>
          <div className="sticky-foot mt-4">
            <button type="button" onClick={() => { thought.current = Date.now() - shownAt.current; setOpen(true); }} className="btn btn-primary btn-big w-full">Anlamını göster</button>
          </div>
          <p className="text-muted text-sm text-center mt-3">Önce içinden söyle, sonra göster.</p>
        </>
      ) : (
        <>
          <WordDetail word={word} />
          <div className="sticky-foot mt-4">
            <div className="card p-2.5 shadow-lg grid grid-cols-3 gap-2">
              <button type="button" onClick={() => rate("wrong")} className="btn btn-danger !px-2">Bilemedim</button>
              <button type="button" onClick={() => rate("hard")} className="btn btn-gold !px-2">Zorlandım</button>
              <button type="button" onClick={() => rate("known")} className="btn btn-primary !px-2">Bildim</button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
