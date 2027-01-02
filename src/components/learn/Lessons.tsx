"use client";
// Ders anlatımları. Hoca akışı ile Gramer / Kur'an bölümleri aynı gövdeleri kullanır.
import { useState } from "react";
import type { GrammarTopic, SentenceAnalysis, Word } from "@/data/types";
import type { ReadingItem, ReadingLesson } from "@/data/readingTypes";
import { grammarById, lessonById, letterByChar, sentenceAudio, sentenceById, type Step } from "@/lib/tutor";
import { ayahUrl, playUrls, recitationOf, wordUrl } from "@/lib/audio";
import { wordById } from "@/lib/learning";
import { Ar, Bar, Listen, Rich } from "@/components/ui";
import { WordDetail } from "@/components/learn/WordDetail";
import Icon from "@/components/Icon";

export function Coach({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex gap-3 items-start">
      <div aria-hidden className="w-11 h-11 shrink-0 rounded-t-[1.4rem] rounded-b-lg flex items-center justify-center text-2xl bg-leaf text-[#D9B66A]"><Icon name="mihrap" /></div>
      <div className="card-soft !rounded-tl-sm px-4 py-3 leading-relaxed flex-1 min-w-0">{children}</div>
    </div>
  );
}

// ─── Okuma dersleri ─────────────────────────────────────────────────────────

function ItemRow({ item }: { item: ReadingItem }) {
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

function LetterCard({ char }: { char: string }) {
  const letter = letterByChar[char];
  return (
    <li className="card-soft p-4">
      <div className="flex items-center gap-4">
        <Ar className="text-6xl w-16 text-center !leading-[1.5]">{char}</Ar>
        <div className="flex-1">
          <div className="font-bold text-lg">{letter.name} <span className="font-normal text-base text-bronze">· {letter.sound}</span></div>
          <p className="text-muted text-sm leading-relaxed">{letter.tip}</p>
        </div>
      </div>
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

export function ReadingBody({ lesson }: { lesson: ReadingLesson }) {
  return (
    <div>
      <Coach><Rich text={lesson.explain} /></Coach>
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
                  <button key={i} type="button" onClick={() => playUrls([wordUrl([lesson.surah!, verse.n, i + 1])])}
                    className="ar ar-word text-3xl rounded-lg px-1 hover:text-leaf hover:bg-mint">{word}</button>
                ))}
              </div>
            </li>
          ))}
        </ol>
      )}
      {lesson.verses && <p className="text-muted text-sm mt-3">Önce ayeti dinle, sonra kelimelere tek tek dokunup ardından tekrar et.</p>}
    </div>
  );
}

// ─── Kelime dersi: her kelime tek tek tanıtılır ─────────────────────────────

function WordsIntro({ words, onStart }: { words: Word[]; onStart: () => void }) {
  const [index, setIndex] = useState(0);
  const last = index === words.length - 1;
  return (
    <div>
      <div className="flex items-center gap-3 mb-3">
        <div className="flex-1"><Bar value={((index + 1) / words.length) * 100} label="Kelime tanıtımı" /></div>
        <span className="text-muted text-sm tabular-nums">{index + 1}/{words.length}</span>
      </div>
      <WordDetail key={words[index].id} word={words[index]} />
      <div className="sticky-foot mt-4">
        <div className="card p-2.5 shadow-lg flex gap-2">
          <button type="button" disabled={index === 0} onClick={() => setIndex(index - 1)} className="btn btn-soft" aria-label="Önceki kelime"><Icon name="geri" /></button>
          <button type="button" onClick={() => (last ? onStart() : setIndex(index + 1))} className="btn btn-primary flex-1">
            {last ? "Alıştırmaya geç" : "Sıradaki kelime"} <Icon name="ileri" />
          </button>
        </div>
      </div>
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
      <p className="rounded-xl px-3.5 py-2.5 text-sm leading-relaxed bg-honey text-bronze"><Icon name="kandil" /> <Rich text={topic.memory_hint} /></p>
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

export function LessonIntro({ step, onStart }: { step: Step; onStart: () => void }) {
  if (step.kind === "words") {
    const list = (step.wordIds ?? []).map(id => wordById.get(id)).filter((w): w is Word => !!w);
    return <WordsIntro words={list} onStart={onStart} />;
  }
  return (
    <div>
      {step.kind === "reading" && <ReadingBody lesson={lessonById[step.lessonId!]} />}
      {step.kind === "grammar" && <GrammarBody topic={grammarById.get(step.grammarId!)!} />}
      {step.kind === "sentence" && <SentenceBody sentence={sentenceById.get(step.sentenceId!)!} />}
      <div className="sticky-foot mt-5"><button type="button" onClick={onStart} className="btn btn-primary btn-big w-full shadow-lg">Alıştırmaya geç <Icon name="ileri" /></button></div>
    </div>
  );
}
