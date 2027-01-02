"use client";
// Dokunulan kelime: ayetteki Türkçe anlamı, parçaları, kökü ve varsa kelime kartı.
import { useEffect, useState } from "react";
import type { Word } from "@/data/types";
import { loadGloss, loadLemmas, type Lemma, type QuranWord } from "@/lib/quranData";
import { describeParts } from "@/lib/morph";
import { readStatuses, type CardStatus } from "@/lib/knownWords";
import { wordUrl } from "@/lib/audio";
import { BASE_PATH } from "@/lib/asset";
import { Ar, Listen, Rich } from "@/components/ui";
import Icon from "@/components/Icon";

const KIND: Record<Lemma[2], string> = { N: "isim", V: "fiil", P: "edat" };
const STATUS: Record<CardStatus, [string, string]> = { yeni: ["kartı var, henüz çalışmadın", "tag"], ogreniliyor: ["öğreniliyor", "tag tag-gold"], ogrenildi: ["öğrenildi", "tag tag-leaf"] };
// Kelime kartları büyük bir dosyadır; ilk dokunuşta bir kez indirilir
let cards: Promise<Map<number, Word>> | null = null;
const loadCards = () => (cards ??= import("@/data/words").then(m => new Map(m.words.map(w => [w.id, w]))));

type Meaning = { text: string; joined: boolean } | "yok" | null;

export function WordPanel({ surah, ayah, index, word, onClose }: { surah: number; ayah: number; index: number; word: QuranWord; onClose: () => void }) {
  const [meaning, setMeaning] = useState<Meaning>(null);
  const [lemmas, setLemmas] = useState<Lemma[]>([]);
  const [card, setCard] = useState<Word | null>(null);

  useEffect(() => {
    let live = true;
    setMeaning(null); setLemmas([]); setCard(null);
    loadGloss(surah, ayah).then(list => {
      if (!live) return;
      // Türkçesi verilmeyen kelimenin anlamı, önceki kelimeyle birlikte yazılmıştır: فِى ٱلْأَرْضِ "yeryüzünde"
      let at = index;
      while (at > 0 && !list?.[at]) at--;
      setMeaning(list?.[at] ? { text: list[at], joined: at !== index } : "yok");
    }, () => { if (live) setMeaning("yok"); });
    loadLemmas().then(async table => {
      const found = word.lemmas.map(i => table[i]).filter(Boolean);
      if (!live) return;
      setLemmas(found);
      const id = found.map(l => l[4]).find(Boolean);
      if (id) { const map = await loadCards(); if (live) setCard(map.get(id) ?? null); }
    }).catch(() => { /* sözlük açılamadı: çözümleme yine gösterilir */ });
    return () => { live = false; };
  }, [surah, ayah, index, word]);

  const parts = describeParts(word.text, word.parts);
  const status = card ? readStatuses().get(card.id) ?? "yeni" : null;
  return (
    <section aria-label="Kelime bilgisi" className="shrink-0 max-h-[46dvh] overflow-y-auto overscroll-contain border-t border-line bg-paper px-4 py-3 shadow-[0_-8px_24px_rgba(110,90,40,.12)]">
      <div className="max-w-2xl mx-auto">
        <div className="flex items-center gap-3">
          <span lang="ar" className="ar-mushaf text-4xl !leading-[1.7]">{word.text}</span>
          <div className="flex-1 min-w-0">
            {meaning === null ? <div className="h-6 w-28 rounded bg-sand animate-pulse" aria-label="Anlam yükleniyor" />
              : meaning !== "yok" ? <><div className="text-xl font-bold leading-snug">{meaning.text}</div>{meaning.joined && <div className="text-muted text-sm">önceki kelimeyle birlikte</div>}</>
              : card ? <><div className="text-xl font-bold leading-snug"><Rich text={card.turkish_meaning} /></div><div className="text-muted text-sm">sözlük anlamı</div></>
              : <div className="text-muted text-sm">Türkçesi şu an alınamadı; internet bağlantını kontrol et.</div>}
          </div>
          <button type="button" onClick={onClose} aria-label="Kapat" className="btn btn-soft !p-0 w-11 shrink-0 !rounded-full"><Icon name="carpi" /></button>
        </div>

        <ul className="grid gap-1.5 mt-2">
          {parts.map((part, i) => (
            <li key={i} className="flex items-baseline gap-3">
              <span lang="ar" className="ar-mushaf text-2xl !leading-[1.6] min-w-[3.5rem] text-leaf">{part.form}</span>
              <span className="text-sm leading-snug"><Rich text={part.label} />{part.detail && <span className="text-muted"> · {part.detail}</span>}</span>
            </li>
          ))}
        </ul>

        <div className="flex flex-wrap items-center gap-2 mt-3">
          <Listen urls={[wordUrl([surah, ayah, index + 1])]} />
          {lemmas.map((l, i) => (
            <span key={i} className="tag !text-sm">
              {l[1] && <>kök <Ar className="text-lg !leading-tight">{[...l[1]].join(" ")}</Ar> ·</>} {KIND[l[2]]} · Kur&apos;an&apos;da {l[3].toLocaleString("tr-TR")} kez
            </span>
          ))}
        </div>

        {card && status && (
          <a href={`${BASE_PATH}/dashboard/#kelimeler/sozluk/${card.id}`} className="card-soft flex items-center gap-3 px-3 py-2 mt-3 no-underline text-ink">
            <Ar word className="text-2xl !leading-[1.5]">{card.arabic}</Ar>
            <span className="flex-1 min-w-0 text-sm"><span className="block font-medium"><Rich text={card.turkish_meaning} /></span><span className={STATUS[status][1]}>{STATUS[status][0]}</span></span>
            <Icon name="ileri" />
          </a>
        )}
      </div>
    </section>
  );
}
