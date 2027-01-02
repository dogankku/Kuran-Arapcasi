"use client";
import { useMemo, useState } from "react";
import type { ProgressMap } from "@/data/types";
import { searchWords } from "@/lib/search";
import { Ar, Rich, Sheet, SheetClose } from "@/components/ui";
import { StatusTag } from "@/components/learn/WordDetail";

export function SearchSheet({ open, onClose, onPick, progress }: {
  open: boolean; onClose: () => void; onPick: (id: number) => void; progress: ProgressMap;
}) {
  const [query, setQuery] = useState("");
  const results = useMemo(() => searchWords(query, 30), [query]);
  return (
    <Sheet open={open} onClose={onClose} label="Kelime ara">
      <div className="p-4 min-h-[60dvh]">
        <div className="flex items-center gap-2 mb-3">
          <input type="search" autoFocus value={query} onChange={event => setQuery(event.target.value)} placeholder="Türkçe, Arapça ya da okunuş"
            onKeyDown={event => { if (event.key === "Escape") { event.preventDefault(); onClose(); } }} aria-label="Kelime ara" autoComplete="off" autoCapitalize="off" spellCheck={false}
            className="flex-1 min-w-0 min-h-11 rounded-xl border border-line bg-cream px-4 text-base outline-none focus:border-leaf" />
          <SheetClose onClose={onClose} />
        </div>
        {!query.trim() ? <p className="text-muted text-sm px-1">Harekesiz de yazabilirsin: كتاب, kitap, kitâb hepsi aynı kelimeyi bulur. Kök için üç harfi yaz: علم.</p>
          : results.length === 0 ? <p className="text-muted px-1">Kartlarda böyle bir kelime yok.</p>
          : (
            <ul>
              {results.map(word => (
                <li key={word.id}>
                  <button type="button" onClick={() => onPick(word.id)} className="w-full flex items-center gap-3 px-1 py-2 text-start border-b border-line/60">
                    <Ar word className="text-2xl min-w-[5rem]">{word.arabic}</Ar>
                    <span className="flex-1 min-w-0">
                      <span className="block font-medium"><Rich text={word.turkish_meaning} /></span>
                      <span className="block text-muted text-xs">{word.transliteration} · {word.part_of_speech}</span>
                    </span>
                    <StatusTag progress={progress[word.id]} />
                  </button>
                </li>
              ))}
            </ul>
          )}
      </div>
    </Sheet>
  );
}
