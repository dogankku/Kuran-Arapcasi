"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { SURAH_LIST } from "@/data/surahList";

const fold = (text: string) => text.toLocaleLowerCase("tr-TR").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/ı/g, "i").replace(/[^a-z0-9]/g, "");

export function SurahPicker({ selected, onSelect, autoFocus = false }: { selected: number; onSelect: (surah: number) => void; autoFocus?: boolean }) {
  const [query, setQuery] = useState("");
  const list = useRef<HTMLUListElement>(null);
  const found = useMemo(() => {
    const q = fold(query);
    return q ? SURAH_LIST.filter(s => String(s.n) === q || fold(s.tr).includes(q) || fold(s.meaning).includes(q)) : SURAH_LIST;
  }, [query]);
  useEffect(() => { list.current?.querySelector('[aria-current="true"]')?.scrollIntoView({ block: "center" }); }, [selected]);
  return (
    <div className="flex flex-col h-full min-h-0">
      <div className="p-3 border-b border-line">
        <input type="search" value={query} onChange={event => setQuery(event.target.value)} placeholder="Sure adı ya da numarası" aria-label="Sure ara" autoFocus={autoFocus}
          className="w-full min-h-11 rounded-xl border border-line bg-paper px-4 text-base outline-none focus:border-leaf" />
      </div>
      <ul ref={list} className="flex-1 min-h-0 overflow-y-auto">
        {found.map(s => (
          <li key={s.n}>
            <button type="button" aria-current={selected === s.n} onClick={() => onSelect(s.n)}
              className={`w-full flex items-center gap-3 px-3.5 py-2 text-start border-b border-line/60 ${selected === s.n ? "bg-mint" : ""}`}>
              <span className="w-7 text-muted text-sm tabular-nums">{s.n}</span>
              <span className="flex-1 min-w-0"><span className="block font-medium">{s.tr}</span><span className="block text-muted text-xs">{s.meaning} · {s.vc} ayet · {s.type === "M" ? "Mekkî" : "Medenî"}</span></span>
              <span lang="ar" className="ar text-xl !leading-[1.5] text-bronze">{s.ar}</span>
            </button>
          </li>
        ))}
        {!found.length && <li className="p-4 text-muted text-sm">Bu adla sure bulunamadı.</li>}
      </ul>
    </div>
  );
}
