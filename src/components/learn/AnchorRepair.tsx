"use client";
// Çapa tazeleme: tekrar tekrar unutulan kelimelerin kartına yeniden bakılır, istenirse öğrenci kendi sahnesini kurar.
import { useState } from "react";
import type { ProgressMap, Word } from "@/data/types";
import { recitationOf } from "@/lib/audio";
import { Bar } from "@/components/ui";
import { Coach, StepFoot, useIntroSound } from "@/components/learn/Lessons";
import { MemoryCard, OwnAnchor } from "@/components/learn/MemoryCard";

export function AnchorRepair({ words, progress, onStart }: { words: Word[]; progress: ProgressMap; onStart: () => void }) {
  const [index, setIndex] = useState(0);
  const word = words[index];
  const last = index === words.length - 1;
  const missed = progress[word.id]?.wrongCount ?? 0;
  useIntroSound(recitationOf(word.arabic), word.id);
  const show = (next: number) => { setIndex(next); window.scrollTo({ top: 0 }); };
  return (
    <div>
      <div className="flex items-center gap-3 mb-3">
        <div className="flex-1"><Bar value={((index + 1) / words.length) * 100} label="Tazelenen çapa" /></div>
        <span className="text-muted text-sm tabular-nums">{index + 1}/{words.length}</span>
      </div>
      {index === 0 ? <div className="mb-3"><Coach>Bu kelime {missed} kez kaçtı. Sahneyi gözünü kapatıp yeniden canlandır; tutmuyorsa kendi sahneni kur.</Coach></div>
        : <p className="text-soft mb-3">Bu kelime {missed} kez kaçtı.</p>}
      <MemoryCard word={word} />
      <OwnAnchor key={word.id} word={word} startOpen />
      <StepFoot index={index} last={last} next="Sıradaki kelime" onBack={() => show(index - 1)} onNext={() => (last ? onStart() : show(index + 1))} />
    </div>
  );
}
