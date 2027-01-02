"use client";
// Dersin hikâyesi: kelimeler Türkçe cümlelerin içinde Arapça durur. Tahmin edilir, dokununca Türkçesi açılır.
import { useMemo, useState } from "react";
import { STORIES } from "@/data/stories";
import { wordById } from "@/lib/learning";
import { Ar } from "@/components/ui";

/** tail: kelimeye yapışan noktalama; satır sonunda tek başına aşağı düşmesin diye kelimeyle birlikte durur */
type Part = { text: string; id?: number; tail?: string };
/** "Kul {212|ibadet etti}." → metin ve kelime parçaları */
function partsOf(story: string): Part[] {
  const parts: Part[] = [];
  story.split(/\{(\d+\|[^}]+)\}/).forEach((piece, i) => {
    if (i % 2) { const [id, text] = piece.split("|"); parts.push({ id: Number(id), text }); return; }
    const last = parts[parts.length - 1];
    const tail = last ? /^[.,;:!?”’)]+/.exec(piece)?.[0] : undefined;
    if (last && tail) last.tail = tail;
    const text = piece.slice(tail?.length ?? 0);
    if (text) parts.push({ text });
  });
  return parts;
}

export function Story({ lesson, onDone, doneLabel = "Devam" }: { /** 1'den başlayan ders numarası */ lesson: number; onDone: () => void; doneLabel?: string }) {
  const parts = useMemo(() => partsOf(STORIES[lesson]), [lesson]);
  const [open, setOpen] = useState<ReadonlySet<number>>(new Set());
  const total = parts.filter(part => part.id).length;
  const all = open.size === total;
  const toggle = (id: number) => setOpen(old => { const next = new Set(old); if (next.has(id)) next.delete(id); else next.add(id); return next; });
  return (
    <div>
      <p className="text-soft leading-relaxed mb-3">Kelimeler bu kez bir hikâyenin içinde. Önce kendin anlamaya çalış; takıldığına dokunursan Türkçesi açılır.</p>
      <p className="card-soft px-4 py-5 text-lg leading-[2.5]">
        {parts.map((part, i) => (!part.id ? <span key={i}>{part.text}</span> : (
          <span key={i} className={part.tail ? "whitespace-nowrap" : undefined}>
            <button type="button" className="weave" data-open={open.has(part.id) ? "" : undefined} aria-expanded={open.has(part.id)} onClick={() => toggle(part.id!)}>
              {open.has(part.id) ? part.text : <Ar word>{wordById.get(part.id)!.arabic}</Ar>}
            </button>{part.tail}
          </span>
        )))}
      </p>
      <p role="status" className="text-muted text-sm text-center mt-3 min-h-5">{open.size > 0 && !all && `${total} kelimenin ${total - open.size} tanesini açmadan okudun.`}</p>
      <div className="sticky-foot mt-2">
        <div className="card p-2.5 shadow-lg flex gap-2">
          <button type="button" onClick={() => setOpen(all ? new Set() : new Set(parts.flatMap(part => part.id ?? [])))} className="btn btn-soft btn-big whitespace-nowrap">{all ? "Arapçaya çevir" : "Hepsini aç"}</button>
          <button type="button" onClick={onDone} className="btn btn-primary btn-big flex-1">{doneLabel}</button>
        </div>
      </div>
    </div>
  );
}
