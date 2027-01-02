"use client";
// "Yeniden anlat": takılınan sorunun konusunu, sorulduğu biçimden farklı bir yolla bir daha öğretir.
import { READING } from "@/data/reading";
import { grammarById, letterByChar, lessonById, sentenceById } from "@/lib/tutor";
import { confusionOf, type Drill } from "@/lib/drills";
import { emptyHabits, type Confusion } from "@/lib/habits";
import { wordById } from "@/lib/learning";
import { ayahUrl, wordUrl } from "@/lib/audio";
import { Ar, Listen, Rich } from "@/components/ui";
import { ItemRow, LetterCard, SentenceBody } from "@/components/learn/Lessons";
import { AnchorLine } from "@/components/learn/MemoryCard";
import { WordDetail } from "@/components/learn/WordDetail";

type Pair = Pick<Confusion, "kind" | "a" | "b">;

/** Karıştırılan iki harf, kelime ya da kural yan yana */
export function Contrast({ pair }: { pair: Pair }) {
  if (pair.kind === "harf") return <ul className="grid sm:grid-cols-2 gap-3">{[pair.a, pair.b].map(char => <LetterCard key={char} char={char} />)}</ul>;
  if (pair.kind === "kelime") {
    return (
      <ul className="grid gap-3">
        {[pair.a, pair.b].map(id => wordById.get(Number(id))!).map(word => (
          <li key={word.id} className="card-soft p-3.5">
            <div className="flex items-center gap-3">
              <Ar word className="text-4xl min-w-[5rem] text-center">{word.arabic}</Ar>
              <div className="flex-1 min-w-0"><div className="text-bronze font-medium text-sm">{word.transliteration}</div><div className="font-bold leading-snug"><Rich text={word.turkish_meaning} /></div></div>
              <Listen compact text={word.arabic} />
            </div>
            <AnchorLine word={word} />
          </li>
        ))}
      </ul>
    );
  }
  const lesson = READING.lessons.find(l => l.rules?.includes(pair.a) && l.rules.includes(pair.b));
  return (
    <div className="grid gap-4">
      {[pair.a, pair.b].map(rule => (
        <section key={rule}>
          <h3 className="text-xl font-bold mb-2">{rule}</h3>
          <ul className="grid gap-2">{lesson?.items?.filter(i => i.rule === rule).slice(0, 2).map((item, i) => <ItemRow key={i} item={item} />)}</ul>
        </section>
      ))}
    </div>
  );
}

export function Remedy({ drill, picked }: { drill: Drill; picked: string }) {
  const pair = picked ? confusionOf(drill, false, picked, emptyHabits()) : null;
  const [type, a, b] = drill.mistakeKey.split(":");
  if (pair) {
    return (
      <>
        <p className="text-soft leading-relaxed mb-3">{pair.kind === "harf" ? "Bu iki harfi karıştırdın. Farkına bak ve ikisini de dinle:" : pair.kind === "kelime" ? "Bu iki kelimeyi karıştırdın. Yan yana bak:" : "Bu iki kuralı karıştırdın. Örneklerini karşılaştır:"}</p>
        <Contrast pair={pair} />
      </>
    );
  }
  if (type === "word" || type === "okunus") { const word = wordById.get(Number(a)); return word ? <WordDetail word={word} /> : null; }
  if (type === "letter") return letterByChar[a] ? <ul><LetterCard char={a} /></ul> : null;
  if (type === "sentence") { const sentence = sentenceById.get(Number(a)); return sentence ? <SentenceBody sentence={sentence} /> : null; }
  if (type === "grammar") {
    const topic = grammarById.get(Number(a));
    return topic ? (
      <div className="grid gap-3">
        <h3 className="text-xl font-bold"><Rich text={topic.title} /></h3>
        <p className="leading-relaxed"><Rich text={topic.description} /></p>
        {topic.examples.slice(0, 2).map(e => (
          <div key={e.ar} className="card-soft px-4 py-3"><Ar className="block text-2xl">{e.ar}</Ar><p className="text-soft"><Rich text={e.tr} /></p>{e.note && <p className="text-muted text-sm"><Rich text={e.note} /></p>}</div>
        ))}
        <p className="rounded-xl px-3.5 py-2.5 leading-relaxed bg-honey text-bronze"><Rich text={topic.memory_hint} /></p>
      </div>
    ) : null;
  }
  if (type === "ayah") {
    const verse = lessonById[`P${a}`]?.verses?.find(v => v.n === Number(b));
    return verse ? (
      <div className="card-soft p-4 text-center">
        <Ar className="block text-3xl">{verse.words.join(" ")}</Ar>
        <p className="text-muted text-sm my-2">Ayeti bir kez dinle, sonra hafızla birlikte söyle.</p>
        <Listen urls={[ayahUrl(Number(a), verse.n)]} label="Ayeti dinle" />
        <ul dir="rtl" className="flex flex-wrap justify-center gap-2 mt-3">
          {verse.words.map((word, i) => <li key={i} className="flex items-center gap-1 rounded-xl border border-line bg-paper ps-3 pe-1"><Ar word className="text-2xl">{word}</Ar><Listen compact urls={[wordUrl([Number(a), verse.n, i + 1])]} /></li>)}
        </ul>
      </div>
    ) : null;
  }
  const lesson = type === "rule" ? READING.lessons.find(l => l.rules?.includes(a)) : lessonById[a];
  if (!lesson) return null;
  const own = lesson.items?.filter(i => (type === "rule" ? i.rule === a : i.ar === drill.text)) ?? [];
  return (
    <div className="grid gap-3">
      {type === "rule" && <h3 className="text-xl font-bold">{a}</h3>}
      <p className="leading-relaxed"><Rich text={lesson.explain} /></p>
      <ul className="grid gap-2">{[...own, ...(lesson.items ?? []).filter(i => !own.includes(i))].slice(0, type === "rule" ? Math.max(2, own.length) : 5).map((item, i) => <ItemRow key={i} item={item} />)}</ul>
    </div>
  );
}
