"use client";
// Hafıza kartları adım adım açılır: yalnız Arapça, istenirse çapa, sonra anlamı. Çapaya bakılan kart "bildim" sayılmaz.
import { useEffect, useRef, useState } from "react";
import type { Answer, Word } from "@/data/types";
import { stopAudio } from "@/lib/audio";
import { Bar, LeaveButton } from "@/components/ui";
import { MemoryCard, OwnAnchor } from "@/components/learn/MemoryCard";
import Icon from "@/components/Icon";

export function CardDeck({ words, onAnswer, onFinish, onLeave }: {
  words: Word[];
  /** ms: kartın görünmesinden cevabı açmaya kadar geçen süre */
  onAnswer: (id: number, answer: Answer, ms: number) => void;
  onFinish: (result: { known: number; hard: number; wrong: number }) => void;
  onLeave: () => void;
}) {
  const [queue, setQueue] = useState(() => words.map(word => ({ word, again: false })));
  const [index, setIndex] = useState(0);
  const [stage, setStage] = useState<0 | 1 | 2>(0);
  const [cued, setCued] = useState(false);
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
    setStage(0);
    setCued(false);
    setIndex(index + 1);
    window.scrollTo({ top: 0 });
  };

  return (
    <div>
      <div className="flex items-center gap-2.5 mb-3">
        <LeaveButton onClick={onLeave} label="Kartları bırak" />
        <div className="flex-1"><Bar value={(index / queue.length) * 100} label="Kart ilerlemesi" /></div>
        <span className="text-muted text-sm tabular-nums">{index + 1}/{queue.length}</span>
      </div>

      {again && <p className="text-center mb-2"><span className="tag tag-gold">Bir daha</span></p>}
      <MemoryCard word={word} stage={stage} />
      {stage === 2 && <OwnAnchor key={word.id} word={word} />}
      <div className="sticky-foot mt-4">
        <div className="card p-2.5 shadow-lg flex gap-2">
          {stage < 2 ? (
            <>
              {stage === 0 && <button type="button" onClick={() => { setStage(1); setCued(true); }} className="btn btn-soft btn-big flex-1 !px-2"><Icon name="kandil" /> Çapayı göster</button>}
              <button type="button" onClick={() => { thought.current = Date.now() - shownAt.current; setStage(2); }} className="btn btn-primary btn-big flex-1 !px-2">Anlamını göster</button>
            </>
          ) : (
            <>
              <button type="button" onClick={() => rate("wrong")} className="btn btn-danger btn-big flex-1 !px-2">Bilemedim</button>
              <button type="button" onClick={() => rate("hard")} className="btn btn-gold btn-big flex-1 !px-2">{cued ? "Çapayla bildim" : "Zorlandım"}</button>
              {!cued && <button type="button" onClick={() => rate("known")} className="btn btn-primary btn-big flex-1 !px-2">Bildim</button>}
            </>
          )}
        </div>
      </div>
      {stage === 0 && <p className="text-muted text-sm text-center mt-3">Önce anlamını içinden söyle. Gelmezse çapasına bak.</p>}
    </div>
  );
}
