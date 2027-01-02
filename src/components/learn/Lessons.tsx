"use client";
// Ders anlatımları. Hoca akışı ile Gramer / Kur'an bölümleri aynı gövdeleri kullanır.
import { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import type { GrammarTopic, SentenceAnalysis, Word } from "@/data/types";
import type { ReadingItem, ReadingLesson } from "@/data/readingTypes";
import { LESSON_CODES, LETTER_SHAPES } from "@/data/codes";
import { grammarById, lessonById, letterByChar, sentenceById, type Step } from "@/lib/tutor";
import { sentenceAudio } from "@/lib/drills";
import { autoSound, ayahUrl, playUrls, recitationOf, stopAudio, wordUrl } from "@/lib/audio";
import { wordById } from "@/lib/learning";
import { Ar, Bar, Listen, Rich } from "@/components/ui";
import { MemoryCard } from "@/components/learn/MemoryCard";
import { WordDetail } from "@/components/learn/WordDetail";
import { TracePad } from "@/components/learn/TracePad";
import type { Recited } from "@/components/learn/ReciteLesson";
import Icon from "@/components/Icon";

// Okuma denetimi büyük bir kitaplıktır; yalnız "Hocaya oku" denince indirilir
const ReciteLesson = dynamic(() => import("@/components/learn/ReciteLesson"), { ssr: false });

/** Tanıtılan harf ya da kelime ekrana gelince sesi kendiliğinden çalınır (ses kapalı değilse). */
export function useIntroSound(urls: readonly string[] | null | undefined, key: string | number) {
  useEffect(() => {
    if (urls?.length && autoSound()) playUrls(urls);
    return stopAudio;
  // Yalnız tanıtılan öğe değişince
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
}

export function Coach({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex gap-3 items-start">
      <div aria-hidden className="w-11 h-11 shrink-0 rounded-t-[1.4rem] rounded-b-lg flex items-center justify-center text-2xl bg-brand text-brand-ink"><Icon name="mihrap" /></div>
      <div className="card-soft !rounded-tl-sm px-4 py-3 leading-relaxed flex-1 min-w-0">{children}</div>
    </div>
  );
}

/** Kuralı ya da biçimi akılda tutan kısa söz */
function MemoryCode({ text, title = "Hafıza kodu" }: { text: string; title?: string }) {
  return <p className="rounded-xl px-3.5 py-2.5 leading-relaxed bg-honey text-bronze"><Icon name="kandil" /> <b>{title}:</b> <Rich text={text} /></p>;
}

// ─── Okuma dersleri ─────────────────────────────────────────────────────────

export function ItemRow({ item }: { item: ReadingItem }) {
  return (
    <li className="card-soft flex items-center gap-3 px-3.5 py-2">
      <div className={`flex-1 min-w-0 ${item.ar.length > 14 ? "" : "flex items-center gap-4"}`}>
      <Ar word className={`text-3xl ${item.ar.length > 14 ? "block" : "min-w-[4.5rem]"}`}>{item.ar}</Ar>
      <div className="min-w-0">
        <div className="font-semibold text-bronze"><Rich text={item.tr} /></div>
        {(item.note || item.rule) && <div className="text-muted text-sm leading-snug"><Rich text={[item.rule, item.note].filter(Boolean).join(" · ")} /></div>}
      </div>
      </div>
      <Listen compact urls={item.audio ? [wordUrl(item.audio)] : undefined} text={item.ar} />
    </li>
  );
}

export function LetterCard({ char }: { char: string }) {
  const letter = letterByChar[char];
  return (
    <li className="card-soft p-4">
      <div className="flex items-center gap-4">
        <Ar className="text-6xl w-16 text-center !leading-[1.5]">{char}</Ar>
        <div className="flex-1">
          <div className="font-bold text-lg">{letter.name} <span className="font-normal text-base text-bronze">· {letter.sound}</span></div>
          <p className="text-soft leading-relaxed">{letter.tip}</p>
        </div>
      </div>
      <p className="mt-2 rounded-xl px-3 py-2 text-sm leading-snug bg-honey text-bronze"><Icon name="kandil" /> <b>Şekli:</b> {LETTER_SHAPES[char]}</p>
      {char !== "ء" && (
        <div className="mt-2 flex items-center gap-3 text-sm text-muted">
          <span>Başta · ortada · sonda</span>
          <Ar className="text-3xl !leading-[1.6] text-ink">{letter.connects ? `${char}\u200D  \u200D${char}\u200D  \u200D${char}` : `${char}  \u200D${char}  \u200D${char}`}</Ar>
        </div>
      )}
      <div className="mt-2 flex items-center gap-3">
        <Ar word className="text-2xl">{letter.example.ar}</Ar>
        <span className="text-bronze text-sm flex-1">{letter.example.tr}</span>
        <Listen compact urls={letter.example.audio ? [wordUrl(letter.example.audio)] : undefined} text={letter.example.ar} />
      </div>
    </li>
  );
}

/** Harf dersi: önce kısa anlatım, sonra her harf tek tek; dinle, biçimlerini gör, parmağınla yaz. */
function LettersIntro({ lesson, onStart }: { lesson: ReadingLesson; onStart: () => void }) {
  const [page, setPage] = useState(0); // 0. sayfa anlatım, sonrakiler harfler
  const letters = lesson.letters!;
  const letter = page ? letterByChar[letters[page - 1]] : null;
  const last = page === letters.length;
  useIntroSound(letter?.example.audio ? [wordUrl(letter.example.audio)] : null, page);
  const show = (next: number) => { setPage(next); window.scrollTo({ top: 0 }); };
  return (
    <div>
      {letter ? (
        <>
          <div className="flex items-center gap-3 mb-3">
            <div className="flex-1"><Bar value={(page / letters.length) * 100} label="Harf tanıtımı" /></div>
            <span className="text-muted text-sm tabular-nums">{page}/{letters.length}</span>
          </div>
          <ul className="mb-3"><LetterCard key={letter.char} char={letter.char} /></ul>
          <TracePad char={letter.char} name={letter.name} />
        </>
      ) : (
        <>
          <Coach><Rich text={lesson.explain} /></Coach>
          <ul className="flex justify-center gap-3 mt-5" dir="rtl">{letters.map(char => <li key={char} className="card-soft px-4"><Ar className="text-5xl !leading-[1.7]">{char}</Ar></li>)}</ul>
        </>
      )}
      <StepFoot index={page} last={last} next={page ? "Sıradaki harf" : "Harfleri tanı"} onBack={() => show(page - 1)} onNext={() => (last ? onStart() : show(page + 1))} />
      {!last && <button type="button" onClick={onStart} className="btn btn-plain w-full mt-2">Bu harfleri biliyorum, doğrudan sor</button>}
    </div>
  );
}

/** Tek tek tanıtılan harf ve kelimelerin altındaki gezinme düğmeleri */
export function StepFoot({ index, last, next, onBack, onNext }: { index: number; last: boolean; next: string; onBack: () => void; onNext: () => void }) {
  return (
    <div className="sticky-foot mt-4">
      <div className="card p-2.5 shadow-lg flex gap-2">
        <button type="button" disabled={index === 0} onClick={onBack} className="btn btn-soft btn-big" aria-label="Önceki"><Icon name="geri" /></button>
        <button type="button" onClick={onNext} className="btn btn-primary btn-big flex-1">{last ? "Alıştırmaya geç" : next} <Icon name="ileri" /></button>
      </div>
    </div>
  );
}

export type ReciteResult = (surah: number, title: string, result: Recited) => void;

export function ReadingBody({ lesson, onRecite }: { lesson: ReadingLesson; onRecite?: ReciteResult }) {
  const [reciting, setReciting] = useState(false);
  return (
    <div>
      <Coach><Rich text={lesson.explain} /></Coach>
      {LESSON_CODES[lesson.id] && <div className="mt-3"><MemoryCode text={LESSON_CODES[lesson.id]} /></div>}
      {lesson.letters && <ul className="grid sm:grid-cols-2 gap-3 mt-4">{lesson.letters.map(char => <LetterCard key={char} char={char} />)}</ul>}
      {lesson.items && <ul className="grid gap-2 mt-4">{lesson.items.map((item, i) => <ItemRow key={i} item={item} />)}</ul>}
      {lesson.items?.some(item => !item.audio && !recitationOf(item.ar)) && <p className="text-muted text-sm mt-2">Kesik çizgili düğmeler cihazın sesiyle okur: tek hecelerin hafız kaydı yoktur.</p>}
      {lesson.verses && lesson.surah && (
        <ol className="grid gap-3 mt-4">
          {lesson.verses.map(verse => (
            <li key={verse.n} className="card-soft p-4">
              <div className="flex items-center justify-between mb-1">
                <span className="text-muted text-sm">{verse.n}. ayet</span>
                <Listen urls={[ayahUrl(lesson.surah!, verse.n)]} label="Ayeti dinle" />
              </div>
              <div dir="rtl" lang="ar" className="flex flex-wrap gap-x-2.5">
                {verse.words.map((word, i) => (
                  <button key={i} type="button" data-word-key={`${verse.n}-${i}`} onClick={() => playUrls([wordUrl([lesson.surah!, verse.n, i + 1])])}
                    className="q-word ar ar-word text-3xl hover:text-leaf">{word}</button>
                ))}
              </div>
            </li>
          ))}
        </ol>
      )}
      {lesson.verses && <p className="text-muted mt-3">Önce ayeti dinle, sonra kelimelere tek tek dokunup ardından tekrar et.</p>}
      {lesson.verses && lesson.surah && onRecite && (
        <section data-reciting={reciting || undefined} className="card-soft p-4 mt-4">
          <h3 className="text-xl font-bold"><Icon name="mikrofon" className="text-leaf" /> Hocaya oku</h3>
          {!reciting ? (
            <>
              <p className="text-soft leading-relaxed mt-1 mb-3">Sureyi sesli oku; okuduğun kelimeyi takip edip yanlış, atlanan ya da fazladan okunanları işaretleyeyim. İstersen bu adımı geçebilirsin.</p>
              <button type="button" onClick={() => setReciting(true)} className="btn btn-outline w-full">Okumaya hazırım</button>
            </>
          ) : <div className="mt-3"><ReciteLesson surah={lesson.surah} verses={lesson.verses} onClose={() => setReciting(false)} onResult={result => onRecite(lesson.surah!, lesson.title.replace("Okuma pratiği: ", ""), result)} /></div>}
        </section>
      )}
    </div>
  );
}

// ─── Kelime dersi: her kelime tek tek tanıtılır ─────────────────────────────

/** İlk kelime dersinin girişi: hafıza çapası nasıl kullanılır? */
function AnchorMethod({ onNext }: { onNext: () => void }) {
  return (
    <div>
      <Coach>Kelimeleri ezberleyerek değil, <b>çapayla</b> öğreneceğiz. Her kartta tanıdık bir söz ve kısa bir sahne var. Örneğin:</Coach>
      <div className="mt-3"><MemoryCard word={wordById.get(4)!} /></div>
      <ol className="grid gap-2 mt-4 leading-snug">
        {["Kelimeyi duy, çapasını bul: kâle, kale.", "Gözünü kapat, sahneyi beş saniye canlandır.", "Kelimeyi bir daha görünce önce kale gelir, sonra anlamı: dedi."].map((text, i) => (
          <li key={i} className="flex items-start gap-3"><span className="w-8 h-8 shrink-0 rounded-full bg-mint text-leaf-dark font-bold flex items-center justify-center">{i + 1}</span><span className="pt-1">{text}</span></li>
        ))}
      </ol>
      <div className="sticky-foot mt-4"><button type="button" onClick={onNext} className="btn btn-primary btn-big w-full shadow-lg">Anladım, kelimelere geç <Icon name="ileri" /></button></div>
    </div>
  );
}

function WordsIntro({ words, explain, onStart }: { words: Word[]; /** İlk derste çapanın nasıl kullanılacağı da anlatılır */ explain: boolean; onStart: () => void }) {
  const [method, setMethod] = useState(explain);
  const [index, setIndex] = useState(0);
  const last = index === words.length - 1;
  useIntroSound(method ? null : recitationOf(words[index].arabic), method ? "giriş" : index);
  const show = (next: number) => { setIndex(next); window.scrollTo({ top: 0 }); };
  if (method) return <AnchorMethod onNext={() => { setMethod(false); window.scrollTo({ top: 0 }); }} />;
  return (
    <div>
      <div className="flex items-center gap-3 mb-3">
        <div className="flex-1"><Bar value={((index + 1) / words.length) * 100} label="Kelime tanıtımı" /></div>
        <span className="text-muted text-sm tabular-nums">{index + 1}/{words.length}</span>
      </div>
      <WordDetail key={words[index].id} word={words[index]} />
      <StepFoot index={index} last={last} next="Sıradaki kelime" onBack={() => show(index - 1)} onNext={() => (last ? onStart() : show(index + 1))} />
      {!last && <button type="button" onClick={onStart} className="btn btn-plain w-full mt-2">Bu kelimeleri biliyorum, doğrudan sor</button>}
    </div>
  );
}

// ─── Gramer ─────────────────────────────────────────────────────────────────

export function GrammarBody({ topic }: { topic: GrammarTopic }) {
  const table = topic.table;
  return (
    <div className="grid gap-4">
      <p className="leading-relaxed"><Rich text={topic.description} /></p>
      <ul className="grid gap-2.5">
        {topic.examples.map(example => (
          <li key={example.ar} className="card-soft px-4 py-3">
            <Ar className="block text-3xl">{example.ar}</Ar>
            <p className="text-soft"><Rich text={example.tr} /></p>
            {example.note && <p className="text-muted text-sm mt-0.5"><Rich text={example.note} /></p>}
            <div className="flex items-center justify-between mt-2"><Listen text={example.ar} /><span className="text-muted text-xs">{example.ref}</span></div>
          </li>
        ))}
      </ul>
      {table && (
        <div className="card-soft overflow-x-auto" tabIndex={0} role="region" aria-label={`${topic.title} tablosu`}>
          <table className="w-full text-sm">
            <thead><tr>{table.head.map((h, i) => <th key={i} scope="col" className="text-start font-semibold text-bronze px-2.5 sm:px-3.5 py-2.5 border-b border-line whitespace-nowrap"><Rich text={h} /></th>)}</tr></thead>
            <tbody>
              {table.rows.map((row, r) => (
                <tr key={r} className="border-b border-line/60 last:border-0">
                  {row.map((cell, c) => <td key={c} className="px-2.5 sm:px-3.5 py-1.5 align-middle">{table.arabic.includes(c) ? <Ar word className="text-2xl whitespace-nowrap">{cell}</Ar> : <Rich text={cell} />}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {topic.pitfall && <p className="rounded-xl px-3.5 py-2.5 text-sm leading-relaxed bg-blush text-brick-dark"><b>Sık hata:</b> <Rich text={topic.pitfall} /></p>}
      <MemoryCode text={topic.memory_hint} title="Hafıza çapası" />
    </div>
  );
}

// ─── Ayet analizi ───────────────────────────────────────────────────────────

export function SentenceBody({ sentence }: { sentence: SentenceAnalysis }) {
  return (
    <div className="grid gap-4">
      <div className="card-soft px-4 py-5 text-center">
        <Ar className="block text-3xl sm:text-4xl">{sentence.arabic}</Ar>
        <p className="text-soft mt-1"><Rich text={sentence.turkish} /></p>
        <div className="mt-3"><Listen urls={sentenceAudio(sentence) ?? undefined} text={sentence.arabic} /></div>
      </div>
      <ol dir="rtl" className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
        {sentence.tokens.map((token, i) => (
          <li key={i} className="card-soft px-3 py-2.5 text-center">
            <Ar word className="block text-2xl">{token.arabic}</Ar>
            <div dir="ltr">
              <div className="font-semibold text-sm"><Rich text={token.meaning} /></div>
              <div className="text-bronze text-xs mt-0.5"><Rich text={token.role} /></div>
              {token.note && <div className="text-muted text-xs mt-1 leading-snug"><Rich text={token.note} /></div>}
            </div>
          </li>
        ))}
      </ol>
      <div className="leading-relaxed">
        <div className="text-bronze font-semibold text-sm mb-1"><Rich text={sentence.pattern} /></div>
        <p><Rich text={sentence.explanation} /></p>
      </div>
    </div>
  );
}

// ─── Adım anlatımı (hoca akışı) ─────────────────────────────────────────────

export function LessonIntro({ step, wordIds = step.wordIds, explain = false, onStart, onRecite }: {
  step: Step;
  /** Dersin bugün çalışılacak kelimeleri */
  wordIds?: number[];
  /** Öğrenci kelimelere yeni başladıysa çapa yöntemi de anlatılır */
  explain?: boolean;
  onStart: () => void;
  onRecite?: ReciteResult;
}) {
  if (step.kind === "words") {
    const list = (wordIds ?? []).map(id => wordById.get(id)).filter((w): w is Word => !!w);
    return <WordsIntro words={list} explain={explain} onStart={onStart} />;
  }
  if (step.kind === "reading" && lessonById[step.lessonId!].letters) return <LettersIntro lesson={lessonById[step.lessonId!]} onStart={onStart} />;
  return (
    <div>
      {step.kind === "reading" && <ReadingBody lesson={lessonById[step.lessonId!]} onRecite={onRecite} />}
      {step.kind === "grammar" && <GrammarBody topic={grammarById.get(step.grammarId!)!} />}
      {step.kind === "sentence" && <SentenceBody sentence={sentenceById.get(step.sentenceId!)!} />}
      <div className="sticky-foot mt-5"><button type="button" onClick={onStart} className="btn btn-primary btn-big w-full shadow-lg">Alıştırmaya geç <Icon name="ileri" /></button></div>
    </div>
  );
}
