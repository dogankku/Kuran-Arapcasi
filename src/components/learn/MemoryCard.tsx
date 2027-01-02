"use client";
// Hafıza kartı: kelime, okunuşu, anlamı, resmi ve çapası bir arada. Ders, tekrar, sözlük, soru ve albüm aynı kartı kullanır.
import { createContext, useContext, useState, type ReactNode } from "react";
import type { Word } from "@/data/types";
import { GROUP_INFO, OWN_LIMIT, anchorOf, groupOf, maskOwn, maskScene, pictureOf, sceneParts, type OwnAnchors } from "@/lib/anchors";
import { WORD_ORDER } from "@/lib/learning";
import { Ar, Listen, Rich } from "@/components/ui";
import Icon from "@/components/Icon";

// Kartlar çok yerde, çok derinde kullanılır; öğrencinin yazdığı çapalar bağlamla ulaşır.
const AnchorStore = createContext<{ own: OwnAnchors; save: (id: number, text: string) => void }>({ own: {}, save: () => {} });
export const AnchorProvider = AnchorStore.Provider;

/** Kartın resmi. Özgün görseli olmayan kartta simge, yıldız süslemenin içinde durur. */
export function Picture({ word, className = "" }: { word: Word; className?: string }) {
  return (
    <span className={`hpic ${className}`} data-simge={word.art ? undefined : ""}>
      <img src={pictureOf(word)} alt="" loading="lazy" decoding="async" />
    </span>
  );
}

/** Çapanın sahnesi; `hidden` ise kelimenin anlamı boş bırakılır. */
function Scene({ word, hidden = false }: { word: Word; hidden?: boolean }) {
  const own = useContext(AnchorStore).own[word.id];
  if (own) return <Rich text={hidden ? maskOwn(own, word.turkish_meaning) : own} />;
  const { scene } = anchorOf(word.id);
  if (hidden) return <Rich text={maskScene(scene)} />;
  return <>{sceneParts(scene).map((part, i) => (part.meaning ? <b key={i} className="hmean">{part.text}</b> : <Rich key={i} text={part.text} />))}</>;
}

/** Anahtar söz; öğrenci kendi çapasını yazdıysa onun yerine "senin çapan" yazar. */
function Key({ word }: { word: Word }) {
  const { own } = useContext(AnchorStore);
  const group = groupOf(word.id, own);
  return (
    <>
      {group !== "kendi" && <span className="hkey">{anchorOf(word.id).key}</span>}
      <span className="hkind">{GROUP_INFO[group].tag}</span>
    </>
  );
}

/**
 * Bütün kart. `stage` ile adım adım açılır:
 * 0 yalnız Arapça, 1 okunuş ve çapa (anlam gizli), 2 hepsi.
 */
export function MemoryCard({ word, stage = 2 }: { word: Word; stage?: 0 | 1 | 2 }) {
  return (
    <div className="hcard max-w-md mx-auto">
      <span className="hno" aria-label={`${WORD_ORDER.indexOf(word.id) + 1}. kart`}>{WORD_ORDER.indexOf(word.id) + 1}</span>
      <span className="hlisten"><Listen compact text={word.arabic} /></span>
      <Ar word className={`hword ${stage === 0 ? "text-6xl sm:text-7xl" : "text-5xl"}`}>{word.arabic}</Ar>
      {stage > 0 && <span className="hread">{word.transliteration}</span>}
      {stage === 2 && <span className="hmeaning"><Rich text={word.turkish_meaning} /></span>}
      {stage > 0 && (
        <>
          <Picture word={word} />
          <p className="hcap"><b className="hlabel">Hafıza:</b> <Key word={word} /><span className="hscene"><Scene word={word} hidden={stage === 1} /></span></p>
        </>
      )}
    </div>
  );
}

/** Albümdeki küçük kart; öğrenilen kelimede köşede onay işareti durur. */
export function MiniCard({ word, known = false, onOpen }: { word: Word; known?: boolean; onOpen: () => void }) {
  return (
    <button type="button" onClick={onOpen} className="hcard hcard-mini">
      {known && <span className="hno !min-w-7 !h-7 !p-0 text-base" title="Öğrenildi"><Icon name="onay" /><span className="sr-only">Öğrenildi</span></span>}
      <Picture word={word} />
      <Ar word className="hword text-3xl">{word.arabic}</Ar>
      <span className="hread">{word.transliteration}</span>
      <span className="hmeaning"><Rich text={word.turkish_meaning} /></span>
    </button>
  );
}

/** Soru sırasında ipucu: resim, anahtar söz ve anlamı gizlenmiş sahne */
export function AnchorHint({ word }: { word: Word }) {
  return (
    <div className="hcard hcard-row">
      <Picture word={word} />
      <p className="hcap"><Key word={word} /><span className="hscene"><Scene word={word} hidden /></span></p>
    </div>
  );
}

/** Çapadan kelimeye sorusu: kartın resmi ya da anahtar sözü gösterilir, sahnede anlam boştur. */
export function AnchorQuestion({ word, cue }: { word: Word; cue: "resim" | "soz" }) {
  const own = useContext(AnchorStore).own[word.id];
  return (
    <div className="hcard max-w-md mx-auto">
      {cue === "resim" ? <Picture word={word} /> : <span className="hkey text-3xl leading-tight py-3">{own ? "Senin çapan" : anchorOf(word.id).key}</span>}
      <p className="hcap"><span className="hscene"><Scene word={word} hidden /></span></p>
    </div>
  );
}

/** Cevaptan sonra: küçük resim, istenirse okunuş ve anlam, sonra sahne */
export function AnchorLine({ word, lead }: { word: Word; lead?: ReactNode }) {
  const { own } = useContext(AnchorStore);
  return (
    <div className="flex items-start gap-3 mt-2">
      <Picture word={word} className="hpic-small" />
      <div className="flex-1 min-w-0">
        {lead}
        <p className="text-sm leading-snug text-soft"><b className="text-bronze">Hafıza{own[word.id] ? "" : `: ${anchorOf(word.id).key}`}.</b> <Scene word={word} /></p>
      </div>
    </div>
  );
}

/** Kendi çapasını yazma: öğrencinin kurduğu sahne, hazır olandan daha iyi akılda kalır. */
export function OwnAnchor({ word, startOpen = false }: { word: Word; startOpen?: boolean }) {
  const { own, save } = useContext(AnchorStore);
  const current = own[word.id] ?? "";
  const [open, setOpen] = useState(startOpen);
  const [text, setText] = useState(current);
  const meaning = word.turkish_meaning.split(" / ")[0];
  const finish = (value: string) => { save(word.id, value); setText(value); setOpen(false); };
  if (!open) {
    return <button type="button" onClick={() => { setText(current); setOpen(true); }} className="btn btn-plain w-full mt-1"><Icon name="kalem" /> {current ? "Çapanı değiştir" : "Kendi çapanı yaz"}</button>;
  }
  return (
    <form className="card-soft p-4 mt-3" onSubmit={event => { event.preventDefault(); finish(text.trim()); }}>
      <label className="block">
        <span className="font-semibold">“{word.transliteration}” sana neyi çağrıştırıyor?</span>
        <span className="block text-muted text-sm leading-snug mt-0.5 mb-2">Sesi benzeyen bir söz ya da bildiğin bir yer bul; içinde “{meaning}” geçen kısa, tuhaf bir sahne kur.</span>
        <textarea value={text} onChange={event => setText(event.target.value)} maxLength={OWN_LIMIT} rows={3} placeholder={anchorOf(word.id).scene.replaceAll("*", "")}
          className="w-full rounded-xl border border-line bg-paper px-3.5 py-2.5 text-base leading-snug outline-none focus:border-leaf resize-none" />
      </label>
      <div className="flex gap-2 mt-2">
        <button type="submit" disabled={!text.trim() || text.trim() === current} className="btn btn-primary flex-1">Çapamı kaydet</button>
        <button type="button" onClick={() => setOpen(false)} className="btn btn-soft">Vazgeç</button>
      </div>
      {current && <button type="button" onClick={() => finish("")} className="btn btn-plain w-full mt-1">Hazır çapaya dön</button>}
    </form>
  );
}
