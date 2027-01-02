"use client";
// Bir kelimenin bütün bilgisi: kartın arka yüzü, sözlük penceresi ve ders anlatımı aynı görünümü kullanır.
import type { Word, WordProgress } from "@/data/types";
import { orderedWords, reviewLabel, wordCount, wordStatus } from "@/lib/learning";
import { Ar, Listen, Rich, WordArt } from "@/components/ui";
import Icon from "@/components/Icon";

const STATUS = {
  yeni: ["Yeni", "tag", null],
  ogreniliyor: ["Öğreniliyor", "tag tag-gold", "filiz"],
  ogrenildi: ["Öğrenildi", "tag tag-leaf", "onay"],
} as const;

/** `compact`: dar ekranda yazı yerine yalnız simge (liste satırlarında kelimeye yer kalsın) */
export function StatusTag({ progress, compact = false }: { progress: WordProgress | undefined; compact?: boolean }) {
  const [label, className, icon] = STATUS[wordStatus(progress)];
  if (!compact) return <span className={className}>{label}</span>;
  return (
    <span className={`${className} ${icon ? "max-sm:!px-1.5 max-sm:!py-1.5" : "max-sm:hidden"}`} title={label}>
      {icon && <Icon name={icon} className="sm:hidden text-base" />}<span className="max-sm:sr-only">{label}</span>
    </span>
  );
}

function family(word: Word): Word[] {
  return word.root ? orderedWords.filter(w => w.root === word.root && w.id !== word.id).slice(0, 8) : [];
}

export function WordDetail({ word, progress, onOpen }: {
  word: Word;
  /** Verilirse öğrenme durumu ve tekrar günü gösterilir */
  progress?: WordProgress | null;
  /** Verilirse aynı kökten kelimeler tıklanabilir */
  onOpen?: (id: number) => void;
}) {
  const relatives = onOpen ? family(word) : [];
  return (
    <div>
      <div className="card-soft overflow-hidden">
        {word.art && <WordArt word={word} className="h-40" />}
        <div className="px-4 pt-3 pb-4 text-center">
          <Ar word className="block text-5xl">{word.arabic}</Ar>
          <div className="text-bronze font-medium">{word.transliteration}</div>
          <div className="text-2xl font-bold mt-1"><Rich text={word.turkish_meaning} /></div>
          <div className="flex flex-wrap items-center justify-center gap-2 mt-3">
            <Listen text={word.arabic} />
            <span className="tag">{word.part_of_speech}</span>
            {word.root && <span className="tag">kök <Ar className="!leading-tight text-base">{word.root}</Ar></span>}
            {wordCount(word.id) > 0 && <span className="tag">Kur&apos;an&apos;da {wordCount(word.id).toLocaleString("tr-TR")} kez</span>}
          </div>
          {(word.muzari || word.plural) && (
            <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1 mt-3 text-sm text-muted">
              {word.muzari && <span>geniş zamanı <Ar word className="text-2xl text-ink align-middle ms-1">{word.muzari}</Ar></span>}
              {word.plural && <span>çoğulu <Ar word className="text-2xl text-ink align-middle ms-1">{word.plural}</Ar></span>}
            </div>
          )}
        </div>
      </div>

      {word.warn && (
        <p className="mt-3 rounded-xl px-3.5 py-2.5 text-sm leading-relaxed bg-blush text-brick-dark"><b>Dikkat:</b> <Rich text={word.warn} /></p>
      )}
      <p className="mt-3 rounded-xl px-3.5 py-2.5 text-sm leading-relaxed bg-honey text-bronze">
        <Icon name="kandil" /> <Rich text={word.memory_hint} />
      </p>

      <div className="card-soft px-4 py-3 mt-3">
        <Ar className="block text-2xl">{word.example_arabic}</Ar>
        <p className="text-sm text-soft mt-1"><Rich text={word.example_turkish} /></p>
        <div className="flex items-center justify-between gap-2 mt-2">
          <Listen text={word.example_arabic} label="Örneği dinle" />
          <span className="text-muted text-xs">{word.example_ref}</span>
        </div>
      </div>

      <details className="mt-3 card-soft px-4 py-2.5">
        <summary className="flex items-center justify-between font-medium text-sm min-h-9">Dil bilgisi <span className="chevron"><Icon name="asagi" /></span></summary>
        <p className="text-sm text-soft leading-relaxed pb-1"><Rich text={word.grammar_note} /></p>
      </details>

      {relatives.length > 0 && (
        <div className="mt-3">
          <div className="text-sm text-muted mb-1.5">Aynı kökten</div>
          <div className="flex flex-wrap gap-2">
            {relatives.map(w => (
              <button key={w.id} type="button" onClick={() => onOpen!(w.id)} className="chip">
                <Ar word className="text-xl !leading-none">{w.arabic}</Ar><span className="text-muted">{w.turkish_meaning.split(" / ")[0]}</span>
              </button>
            ))}
          </div>
        </div>
      )}
      {progress !== undefined && (
        <div className="flex items-center justify-between gap-2 mt-4 text-sm text-muted">
          <StatusTag progress={progress ?? undefined} />
          <span>{reviewLabel(progress ?? undefined)}</span>
        </div>
      )}
    </div>
  );
}
