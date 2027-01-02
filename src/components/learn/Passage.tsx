"use client";
// Anlayabileceğin ayet: kelimelerinin çoğu çalışılmış bir ayet; önce kendin anlarsın, sonra meal açılır.
import { useEffect, useRef, useState } from "react";
import { SURAH_LIST } from "@/data/surahList";
import { wordById } from "@/lib/learning";
import { loadGloss, loadLemmas, loadMeal, loadSurah, type Verse } from "@/lib/quranData";
import { ayahUrl } from "@/lib/audio";
import { BASE_PATH } from "@/lib/asset";
import { Listen, Rich } from "@/components/ui";

/** 0 anlamadım, 1 kısmen, 2 anladım */
export type Understood = 0 | 1 | 2;

export function PassageView({ surah, ayah, onRate }: { surah: number; ayah: number; onRate: (rate: Understood, ms: number) => void }) {
  const [verse, setVerse] = useState<Verse | null>(null);
  const [meanings, setMeanings] = useState<string[]>([]);
  const [meal, setMeal] = useState<{ text: string; /** Meal komşu ayetle tek cümlede verilmiş */ joined: boolean } | null>(null);
  const [failed, setFailed] = useState(false);
  const [open, setOpen] = useState<ReadonlySet<number>>(new Set());
  const [shown, setShown] = useState(false);
  const startedAt = useRef(Date.now());
  const info = SURAH_LIST[surah - 1];

  useEffect(() => {
    let live = true;
    setVerse(null); setMeanings([]); setMeal(null); setFailed(false); setOpen(new Set()); setShown(false);
    startedAt.current = Date.now();
    (async () => {
      try {
        const [verses, lemmas] = await Promise.all([loadSurah(surah), loadLemmas()]);
        const own = verses[ayah - 1];
        // Ayetteki karşılık Quran.com'dan gelir; gelmezse kelime kartındaki anlam gösterilir
        const cards = own.words.map(w => { const id = w.lemmas.map(i => lemmas[i]?.[4]).find(Boolean); return id ? wordById.get(id)?.turkish_meaning ?? "" : ""; });
        if (live) { setVerse(own); setMeanings(cards); }
        const gloss = await loadGloss(surah, ayah).catch(() => null);
        if (live && gloss) setMeanings(cards.map((card, i) => gloss[i] || card));
      } catch { if (live) setFailed(true); }
    })();
    loadMeal(surah).then(list => {
      const text = list[ayah - 1] ?? "";
      if (live) setMeal({ text, joined: text === list[ayah] || text === list[ayah - 2] });
    }, () => { if (live) setMeal({ text: "", joined: false }); });
    return () => { live = false; };
  }, [surah, ayah]);

  const toggle = (i: number) => setOpen(old => { const next = new Set(old); if (next.has(i)) next.delete(i); else next.add(i); return next; });
  if (failed) return <p className="card-soft p-5 text-center text-muted">Ayet açılamadı; internet bağlantını kontrol et. <button type="button" onClick={() => onRate(1, 0)} className="underline">Geç</button></p>;
  if (!verse) return <div className="card-soft h-56 animate-pulse" aria-busy="true" aria-label="Ayet yükleniyor" />;
  return (
    <div>
      <p className="text-soft leading-relaxed mb-3">{shown ? "Anladığınla karşılaştır:" : "Önce kendin anlamaya çalış. Takıldığın kelimeye dokunursan anlamı açılır."}</p>
      <div className="card-soft px-3 py-4">
        <div dir="rtl" lang="ar" className="flex flex-wrap justify-center gap-x-1.5 gap-y-2">
          {verse.words.map((word, i) => (
            <button key={i} type="button" aria-expanded={shown || open.has(i)} onClick={() => toggle(i)} className={`rounded-xl px-1.5 pb-1 text-center ${open.has(i) && !shown ? "bg-honey" : ""}`}>
              <span className="ar-mushaf block text-3xl">{word.text}</span>
              <span dir="ltr" lang="tr" className={`block mt-2 text-sm leading-tight text-bronze max-w-[8rem] min-h-[1.2rem] ${shown || open.has(i) ? "" : "opacity-0"}`}>{shown || open.has(i) ? <Rich text={meanings[i] || "—"} /> : "·"}</span>
            </button>
          ))}
        </div>
        <div className="flex items-center justify-between gap-2 mt-3">
          <Listen urls={[ayahUrl(surah, ayah)]} label="Hafızdan dinle" />
          <a href={`${BASE_PATH}/hatim/#${surah}:${ayah}`} className="text-muted text-sm underline">{info.tr} {ayah}</a>
        </div>
      </div>
      {!shown ? (
        <button type="button" onClick={() => setShown(true)} className="btn btn-primary btn-big w-full mt-4">Anlamını göster</button>
      ) : (
        <>
          {meal?.text ? <p className="card-soft px-4 py-3 mt-3 leading-relaxed"><span className="block text-muted text-sm">Meal (Diyanet){meal.joined && ", komşu ayetlerle birlikte"}</span>{meal.text}</p>
            : meal && <p className="text-muted text-sm mt-3">Meal şu an yüklenemedi; kelime anlamlarından yararlanabilirsin.</p>}
          <p className="font-semibold mt-4 mb-2 text-center">Ne kadarını anlamıştın?</p>
          <div className="grid grid-cols-3 gap-2">
            {([[0, "Anlamadım", "btn-soft"], [1, "Kısmen", "btn-gold"], [2, "Anladım", "btn-primary"]] as const).map(([rate, label, look]) => (
              <button key={rate} type="button" onClick={() => onRate(rate, Date.now() - startedAt.current)} className={`btn btn-big !px-2 ${look}`}>{label}</button>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
