"use client";
// Kelimeler: dersler, hafıza kartları, tekrar, test ve sözlük.
import { useEffect, useMemo, useState } from "react";
import type { Answer, ProgressMap, Word } from "@/data/types";
import { WORD_LESSONS } from "@/data/generated/vocabStats";
import {
  LEVELS, coverageOf, dueWords, isStudied, levelProgress, orderedWords, percent, reviewForecast, wordById, wordCount, wordLevel,
} from "@/lib/learning";
import { searchWords } from "@/lib/search";
import { shuffle, type QuizMode } from "@/lib/quiz";
import { recitationOf } from "@/lib/audio";
import { matchDrills, newWordDrills, wordDrill, type Drill } from "@/lib/drills";
import { EXAMPLE_SPOTS } from "@/data/generated/exampleSpots";
import type { Learner } from "@/components/app/useLearner";
import { goBack, type Route } from "@/components/app/route";
import { Tabs } from "@/components/app/Tabs";
import { CardDeck } from "@/components/learn/CardDeck";
import { DrillRunner, type DrillResult } from "@/components/learn/Drills";
import { MiniCard } from "@/components/learn/MemoryCard";
import { Story } from "@/components/learn/Story";
import { StatusTag } from "@/components/learn/WordDetail";
import { Ar, Bar, Empty, LeaveButton, Rich, usePaged, useStudyScreen } from "@/components/ui";
import Icon from "@/components/Icon";

const TABS = ["dersler", "kartlar", "tekrar", "test", "sozluk"] as const;

export function WordsSection({ learner, route, openWord }: { learner: Learner; route: Route; openWord: (id: number) => void }) {
  const tab = (TABS as readonly string[]).includes(route.tab) ? route.tab : "dersler";
  const due = dueWords(learner.progress, learner.today || undefined).length;
  return (
    <>
      <Tabs base="kelimeler" active={tab} label="Kelime bölümleri" items={[
        { id: "dersler", label: "Dersler" }, { id: "kartlar", label: "Kartlar" }, { id: "tekrar", label: "Tekrar", count: due }, { id: "test", label: "Test" }, { id: "sozluk", label: "Sözlük" },
      ]} />
      {tab === "dersler" && (route.item ? <Lesson key={route.item} index={Number(route.item) - 1} learner={learner} openWord={openWord} /> : <Lessons progress={learner.progress} />)}
      {tab === "kartlar" && <Album learner={learner} set={route.item} openWord={openWord} />}
      {tab === "tekrar" && <Review learner={learner} />}
      {tab === "test" && <Quiz learner={learner} />}
      {tab === "sozluk" && <Dictionary progress={learner.progress} openWord={openWord} initial={Number(route.item) || null} />}
    </>
  );
}

// ─── Dersler ────────────────────────────────────────────────────────────────

const lessonStudied = (index: number, progress: ProgressMap) => WORD_LESSONS[index].words.filter(id => isStudied(progress[id])).length;

function Lessons({ progress }: { progress: ProgressMap }) {
  const levels = levelProgress(progress);
  const next = WORD_LESSONS.findIndex((l, i) => lessonStudied(i, progress) < l.words.length);
  const openLevel = next >= 0 ? WORD_LESSONS[next].level : 1;
  return (
    <div className="grid gap-4">
      <p className="text-muted leading-relaxed">
        {orderedWords.length} kelime, Kur&apos;an metnindeki kelimelerin {percent(coverageOf(orderedWords.map(w => w.id)))} kadarını karşılar. Sıra, önce her gün okuduğun sureler, sonra sıklıktır.
      </p>
      {levels.map(level => (
        <details key={level.level} open={level.level === openLevel} className="card px-4 py-3">
          <summary className="flex items-center gap-3 py-1">
            <span className="w-9 h-9 shrink-0 rounded-full bg-mint text-leaf-dark font-bold flex items-center justify-center">{level.level}</span>
            <span className="flex-1 min-w-0">
              <span className="block font-display font-bold text-xl leading-tight">{level.title}</span>
              <span className="block text-muted text-sm">{level.known}/{level.total} öğrenildi · buraya kadar {percent(level.share)}</span>
            </span>
            <span className="chevron text-muted"><Icon name="asagi" /></span>
          </summary>
          <p className="text-sm text-muted leading-relaxed mt-1 mb-2">{level.text}</p>
          <Bar value={(level.known / level.total) * 100} label={`${level.title} ilerlemesi`} />
          <ol className="mt-3 grid sm:grid-cols-2 gap-2">
            {WORD_LESSONS.map((lesson, i) => lesson.level === level.level && (
              <li key={i}>
                <a href={`#kelimeler/dersler/${i + 1}`} className={`card-soft flex items-center gap-3 px-3 py-2 no-underline text-ink ${i === next ? "!border-leaf !bg-mint" : ""}`}>
                  <span className={`text-lg ${lessonStudied(i, progress) === lesson.words.length ? "text-leaf" : "text-gold"}`}>
                    <Icon name={lessonStudied(i, progress) === lesson.words.length ? "onayDaire" : i === next ? "play" : "ayet"} />
                  </span>
                  <span className="flex-1 min-w-0">
                    <span className="block font-medium">{lesson.title}</span>
                    <Ar className="block text-lg !leading-[1.6] text-muted truncate">{lesson.words.slice(0, 4).map(id => wordById.get(id)!.arabic).join("  ")}</Ar>
                  </span>
                  <span className="text-muted text-sm tabular-nums">{lessonStudied(i, progress)}/{lesson.words.length}</span>
                </a>
              </li>
            ))}
          </ol>
        </details>
      ))}
    </div>
  );
}

function Lesson({ index, learner, openWord }: { index: number; learner: Learner; openWord: (id: number) => void }) {
  const lesson = WORD_LESSONS[index];
  const list = useMemo(() => (lesson?.words ?? []).map(id => wordById.get(id)!).filter(Boolean), [lesson]);
  const [mode, setMode] = useState<"list" | "cards" | "match" | "story" | "quiz">("list");
  if (!lesson) return <Empty title="Böyle bir ders yok"><a href="#kelimeler/dersler" className="text-leaf underline">Ders listesine dön</a></Empty>;
  const show = (next: typeof mode) => { setMode(next); window.scrollTo({ top: 0 }); };
  const back = () => show("list");
  if (mode === "cards") return <Cards words={list} onAnswer={learner.answerWord} onExit={back} />;
  if (mode === "match") return <Round drills={() => matchDrills(list, "kart")} learner={learner} onExit={back} />;
  if (mode === "quiz") return <Round drills={() => newWordDrills(list)} learner={learner} onExit={back} />;
  if (mode === "story") {
    return (
      <StudyArea>
        <div className="flex items-center gap-1 mb-2"><LeaveButton onClick={back} label="Derse dön" /><h2 className="text-2xl font-bold">{lesson.title} hikâyesi</h2></div>
        <Story lesson={index + 1} onDone={back} doneLabel="Bitti" />
      </StudyArea>
    );
  }
  return (
    <section className="card p-4 sm:p-6">
      <div className="flex items-center justify-between gap-2 mb-3"><a href="#kelimeler/dersler" className="chip"><Icon name="geri" /> Dersler</a><span className="text-muted text-sm">{index + 1}. ders</span></div>
      <h2 className="text-2xl font-bold mb-3">{lesson.title}</h2>
      <CardGrid words={list} progress={learner.progress} onOpen={openWord} />
      <div className="grid grid-cols-2 gap-2 mt-4">
        <button type="button" onClick={() => show("cards")} className="btn btn-primary btn-big !px-2">Kartlarla çalış</button>
        <button type="button" onClick={() => show("quiz")} className="btn btn-outline btn-big !px-2">Kendini sına</button>
        <button type="button" onClick={() => show("match")} className="btn btn-soft !px-2">Resimle eşleştir</button>
        <button type="button" onClick={() => show("story")} className="btn btn-soft !px-2">Hikâyesini oku</button>
      </div>
      {index + 1 < WORD_LESSONS.length && <a href={`#kelimeler/dersler/${index + 2}`} className="btn btn-plain w-full mt-2">Sonraki ders: {WORD_LESSONS[index + 1].title}</a>}
    </section>
  );
}

/** Kart, soru ve hikâye turları bütün ekranı kullanır. */
function StudyArea({ children }: { children: React.ReactNode }) {
  useStudyScreen();
  return <section className="session">{children}</section>;
}

function CardGrid({ words, progress, onOpen }: { words: Word[]; progress: ProgressMap; onOpen: (id: number) => void }) {
  return <ul className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">{words.map(word => <li key={word.id} className="flex"><MiniCard word={word} known={!!progress[word.id]?.known} onOpen={() => onOpen(word.id)} /></li>)}</ul>;
}

// ─── Hafıza kartları albümü ─────────────────────────────────────────────────

const METHOD: [string, string][] = [
  ["Çapa", "Kelimeyi tanıdık bir söze bağlar: Türkçedeki akrabasına, sesi benzeyen bir söze ya da bildiğin bir duaya."],
  ["Sahne ve resim", "Söz ile anlam tek bir sahnede buluşur. Gözünü kapatıp canlandırdıkça akılda kalır."],
  ["Kendi çapan", "Hazır sahne sana bir şey demiyorsa kendininkini yaz; en kalıcısı odur."],
  ["Hikâye", "Dersin kelimeleri kısa bir hikâyede yan yana gelir."],
  ["Hafıza yolu", "Kısa surelerin ayetleri, hayalinde yürüdüğün bir yolun duraklarına yerleşir."],
  ["Aralıklı tekrar", "Kelime oturunca çapa geri çekilir, tekrar araları açılır."],
];

function Album({ learner, set, openWord }: { learner: Learner; set: string; openWord: (id: number) => void }) {
  const { progress, anchors } = learner;
  const [level, setLevel] = useState(1);
  const [mode, setMode] = useState<"list" | "cards" | "match">("list");
  const sets = useMemo(() => [
    { id: "hepsi", label: "Bütün kartlar", words: orderedWords },
    { id: "calistigim", label: "Çalıştıklarım", words: orderedWords.filter(w => isStudied(progress[w.id])) },
    { id: "zor", label: "Zorlandıklarım", words: orderedWords.filter(w => progress[w.id]?.wrongCount >= 2 && !progress[w.id].known) },
    { id: "benim", label: "Kendi çapalarım", words: orderedWords.filter(w => anchors[w.id]) },
  ], [progress, anchors]);
  const chosen = sets.find(s => s.id === set) ?? sets[0];
  const whole = chosen.id === "hepsi";
  const lessons = WORD_LESSONS.filter(l => l.level === level);
  const page = usePaged(whole ? lessons.length : chosen.words.length, whole ? 3 : 24, `${chosen.id}|${level}`);
  const show = (next: typeof mode) => { setMode(next); window.scrollTo({ top: 0 }); };
  // Çalışılacak kartlar tur başında seçilir; cevaplar listeyi değiştirince deste karışmaz
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const deck = useMemo(() => shuffle(chosen.words).slice(0, mode === "match" ? 10 : 20), [mode, chosen.id]);
  if (mode === "cards") return <Cards words={deck} onAnswer={learner.answerWord} onExit={() => show("list")} />;
  if (mode === "match") return <Round drills={() => matchDrills(deck, "album")} learner={learner} onExit={() => show("list")} />;
  return (
    <section>
      <details className="card px-4 py-2.5 mb-4">
        <summary className="flex items-center gap-2.5 min-h-11 font-semibold"><Icon name="kandil" className="text-leaf text-xl" /><span className="flex-1">Hafıza yöntemi nasıl işliyor?</span><span className="chevron text-muted"><Icon name="asagi" /></span></summary>
        <dl className="grid gap-2 pt-1 pb-2">{METHOD.map(([title, text]) => <div key={title}><dt className="inline font-semibold text-bronze">{title}: </dt><dd className="inline text-soft leading-relaxed">{text}</dd></div>)}</dl>
      </details>
      <div className="no-scrollbar flex gap-1.5 overflow-x-auto mb-3 -mx-3 px-3 sm:mx-0 sm:px-0 sm:flex-wrap">
        {sets.map(s => <a key={s.id} href={`#kelimeler/kartlar/${s.id}`} aria-current={s === chosen ? "true" : undefined} className={`chip ${s === chosen ? "chip-on" : ""}`}>{s.label} <span className="tabular-nums opacity-80">{s.words.length}</span></a>)}
      </div>
      {whole ? (
        <>
          <div className="no-scrollbar flex gap-1.5 overflow-x-auto mb-4 -mx-3 px-3 sm:mx-0 sm:px-0 sm:flex-wrap">
            {LEVELS.map(l => <button key={l.level} type="button" aria-pressed={l.level === level} onClick={() => setLevel(l.level)} className={`btn !min-h-10 whitespace-nowrap ${l.level === level ? "btn-soft" : "btn-plain"}`}>{l.title}</button>)}
          </div>
          {lessons.slice(0, page.shown).map(lesson => {
            const index = WORD_LESSONS.indexOf(lesson);
            return (
              <section key={index} className="mb-6">
                <div className="flex items-center justify-between gap-3 mb-2"><h2 className="text-xl font-bold">{lesson.title}</h2><a href={`#kelimeler/dersler/${index + 1}`} className="chip">Dersi aç <Icon name="ileri" /></a></div>
                <CardGrid words={lesson.words.map(id => wordById.get(id)!)} progress={progress} onOpen={openWord} />
              </section>
            );
          })}
        </>
      ) : chosen.words.length === 0 ? (
        <Empty icon="resim" title="Burada henüz kart yok">
          {chosen.id === "benim" ? "Bir kartı açıp “Kendi çapanı yaz” dersen burada toplanır." : chosen.id === "zor" ? "İki kez yanlış yaptığın kelimeler burada birikir." : "Kelime derslerine başladıkça kartların burada birikir."}
        </Empty>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-2 mb-4">
            <button type="button" onClick={() => show("cards")} className="btn btn-primary btn-big !px-2">Kartlarla çalış</button>
            <button type="button" disabled={chosen.words.length < 3} onClick={() => show("match")} className="btn btn-outline btn-big !px-2">Resimle eşleştir</button>
          </div>
          <CardGrid words={chosen.words.slice(0, page.shown)} progress={progress} onOpen={openWord} />
        </>
      )}
      {page.more && <button type="button" onClick={page.more} className="btn btn-soft w-full mt-4">Daha fazla göster</button>}
    </section>
  );
}

export function WordRow({ word, progress, onOpen }: { word: Word; progress: ProgressMap; onOpen: (id: number) => void }) {
  return (
    <li>
      <button type="button" onClick={() => onOpen(word.id)} className="w-full flex items-center gap-3 px-1 py-2 text-start border-b border-line/60">
        <Ar word className="text-2xl min-w-[4.6rem] sm:min-w-[5.5rem]">{word.arabic}</Ar>
        <span className="flex-1 min-w-0">
          <span className="block font-medium leading-snug"><Rich text={word.turkish_meaning} /></span>
          <span className="block text-muted text-xs">{word.transliteration} · {word.part_of_speech}{wordCount(word.id) > 0 && ` · ${wordCount(word.id).toLocaleString("tr-TR")} kez`}</span>
        </span>
        <StatusTag compact progress={progress[word.id]} />
      </button>
    </li>
  );
}

// ─── Kart ve soru turları ───────────────────────────────────────────────────

function Cards({ words, onAnswer, onExit }: { words: Word[]; onAnswer: (id: number, answer: Answer, ms: number) => void; onExit: () => void }) {
  const [result, setResult] = useState<{ known: number; hard: number; wrong: number } | null>(null);
  return (
    <StudyArea>
      {!result ? <CardDeck words={words} onAnswer={onAnswer} onLeave={onExit} onFinish={r => { setResult(r); window.scrollTo({ top: 0 }); }} /> : (
        <Empty icon="onayDaire" title={`${words.length} kart bitti`}>
          {result.known} bildim, {result.hard} zorlandım, {result.wrong} bilemedim. Bir kelime, iki ayrı gün doğru bilinince “öğrenildi” sayılır.
          <span className="block mt-4"><button type="button" onClick={onExit} className="btn btn-primary">Tamam</button></span>
        </Empty>
      )}
    </StudyArea>
  );
}

function Round({ drills, learner, onExit }: { drills: () => Drill[]; learner: Learner; onExit: () => void }) {
  const [round, setRound] = useState(0);
  // Sorular tur başında bir kez üretilir; cevaplar kaydı değiştirince yeniden karışmaz
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const list = useMemo(drills, [round]);
  const [result, setResult] = useState<DrillResult | null>(null);
  if (!list.length) return <Empty title="Bu seçimle soru çıkmadı"><button type="button" onClick={onExit} className="btn btn-soft mt-3">Geri dön</button></Empty>;
  if (!result) {
    return <StudyArea><DrillRunner key={round} drills={list} onAnswer={learner.answerDrill} onLeave={onExit} onFinish={r => { setResult(r); window.scrollTo({ top: 0 }); }} /></StudyArea>;
  }
  const words = [...new Set(result.wrong.map(d => d.wordId))].map(id => wordById.get(id!)).filter((w): w is Word => !!w);
  return (
    <div className="card p-4 sm:p-6">
      <div className="text-center py-3">
        <div className="text-5xl text-gold"><Icon name={result.correct === result.total ? "yildiz8" : "hilal"} /></div>
        <div className="text-2xl font-bold mt-1">{result.total ? `${result.correct}/${result.total} doğru` : "Eşleştirme bitti"}</div>
      </div>
      {words.length > 0 && (
        <div className="card-soft px-4 py-3 mb-4">
          <div className="text-sm text-muted mb-1">Yarın tekrar sorulacaklar</div>
          <ul>{words.map(w => <li key={w.id} className="flex items-center gap-3 py-1"><Ar word className="text-xl min-w-[4.5rem]">{w.arabic}</Ar><Rich text={w.turkish_meaning} /></li>)}</ul>
        </div>
      )}
      <div className="grid sm:grid-cols-2 gap-2">
        <button type="button" onClick={() => { setResult(null); setRound(n => n + 1); }} className="btn btn-primary btn-big">Bir tur daha</button>
        <button type="button" onClick={onExit} className="btn btn-soft btn-big">Bitir</button>
      </div>
    </div>
  );
}

// ─── Tekrar ─────────────────────────────────────────────────────────────────

function Review({ learner }: { learner: Learner }) {
  const { progress, today } = learner;
  const due = useMemo(() => dueWords(progress, today || undefined), [progress, today]);
  const [deck, setDeck] = useState<Word[] | null>(null);
  const week = useMemo(() => reviewForecast(progress, 7, today || undefined), [progress, today]);
  if (deck) return <Cards words={deck} onAnswer={learner.answerWord} onExit={() => { setDeck(null); window.scrollTo({ top: 0 }); }} />;
  const size = Math.min(20, due.length);
  return (
    <div className="grid gap-4">
      {due.length === 0 ? (
        <Empty icon="onayDaire" title="Bugün tekrar bekleyen kelime yok">
          {week.slice(1).some(n => n > 0) ? `Önümüzdeki 6 günde ${week.slice(1).reduce((a, b) => a + b, 0)} kelimenin tekrarı gelecek.` : "Kelime çalıştıkça tekrar zamanı gelenler burada birikir."}
        </Empty>
      ) : (
        <section className="card p-4 sm:p-6">
          <h2 className="text-2xl font-bold">{due.length} kelime tekrar bekliyor</h2>
          <p className="text-muted leading-relaxed mt-1 mb-4">Unutmaya yakın olduğun kelimeler. Bildikçe araları açılır: 1 gün, 3 gün, 1 hafta, 3 hafta…</p>
          <button type="button" onClick={() => { setDeck(due.slice(0, size)); window.scrollTo({ top: 0 }); }} className="btn btn-primary btn-big w-full">
            {due.length > size ? `En gecikmiş ${size} kelimeyle başla` : "Tekrara başla"}
          </button>
          <ul className="flex flex-wrap gap-2 mt-4">{due.slice(0, 40).map(w => <li key={w.id} className="chip !cursor-default"><Ar word className="text-xl !leading-none">{w.arabic}</Ar></li>)}</ul>
        </section>
      )}
      {week.some(n => n > 0) && <Forecast week={week} />}
    </div>
  );
}

export function Forecast({ week }: { week: number[] }) {
  const max = Math.max(1, ...week);
  const day = (offset: number) => offset === 0 ? "Bugün" : new Date(Date.now() + offset * 86_400_000).toLocaleDateString("tr-TR", { weekday: "short" });
  return (
    <section className="card p-4 sm:p-6">
      <h2 className="text-xl font-bold mb-3">Bu haftanın tekrarları</h2>
      <ol className="grid grid-cols-7 gap-1.5 items-end">
        {week.map((n, i) => (
          <li key={i} className="text-center">
            <div className="text-sm font-semibold tabular-nums">{n || ""}</div>
            <div className="h-20 flex items-end"><div className={`w-full rounded-t-md ${i === 0 ? "bg-leaf" : "bg-gold"}`} style={{ height: `${Math.max(n ? 6 : 2, (n / max) * 100)}%`, opacity: n ? 1 : .35 }} /></div>
            <div className="text-muted text-xs mt-1">{day(i)}</div>
          </li>
        ))}
      </ol>
    </section>
  );
}

// ─── Test ───────────────────────────────────────────────────────────────────

const MODES: { id: QuizMode | "esle"; label: string; hint: string }[] = [
  { id: "meaning", label: "Anlamı", hint: "Arapça kelimenin anlamını seç" },
  { id: "reverse", label: "Arapçası", hint: "Türkçesi verilen kelimeyi bul" },
  { id: "listen", label: "Dinleyerek", hint: "Hafızdan duyduğun kelimeyi anla" },
  { id: "cloze", label: "Ayette boşluk", hint: "Ayetteki boşluğa gelen kelimeyi bul" },
  { id: "esle", label: "Resimle eşleştirme", hint: "Kartların resimlerini kelimeleriyle eşleştir" },
  { id: "picture", label: "Resminden", hint: "Kartın resmine bakıp kelimeyi bul" },
  { id: "anchor", label: "Çapasından", hint: "Hafıza çapasından kelimeyi hatırla" },
  { id: "root", label: "Kökü", hint: "Kelimenin üç harfli kökünü bul" },
  { id: "kind", label: "Türü", hint: "İsim mi, fiil mi, edat mı?" },
];

function Quiz({ learner }: { learner: Learner }) {
  const { progress } = learner;
  const studied = useMemo(() => orderedWords.filter(w => isStudied(progress[w.id])), [progress]);
  const [mode, setMode] = useState<QuizMode | "esle">("meaning");
  const [pool, setPool] = useState<"studied" | "1" | "2" | "3" | "4">(studied.length >= 8 ? "studied" : "1");
  const [running, setRunning] = useState(false);
  const source = pool === "studied" ? studied : orderedWords.filter(w => wordLevel(w.id) === Number(pool));
  const make = () => {
    const words = shuffle(source.filter(w => (mode === "listen" ? !!recitationOf(w.arabic) : mode === "root" ? !!w.root : mode === "cloze" ? EXAMPLE_SPOTS[w.id] !== undefined : true))).slice(0, 10);
    return mode === "esle" ? matchDrills(words, "test") : words.map(w => wordDrill(w, mode, "test")).filter((d): d is Drill => !!d);
  };
  if (running) return <Round drills={make} learner={learner} onExit={() => { setRunning(false); window.scrollTo({ top: 0 }); }} />;
  return (
    <section className="card p-4 sm:p-6">
      <h2 className="text-2xl font-bold mb-3">10 soruluk test</h2>
      <div className="text-sm text-muted mb-1.5">Ne sorulsun?</div>
      <div className="grid gap-2 sm:grid-cols-2 mb-4">
        {MODES.map(m => (
          <button key={m.id} type="button" aria-pressed={mode === m.id} onClick={() => setMode(m.id)} className={`card-soft px-4 py-2.5 text-start cursor-pointer ${mode === m.id ? "!border-leaf !bg-mint" : ""}`}>
            <span className="block font-semibold">{m.label}</span><span className="block text-muted text-sm">{m.hint}</span>
          </button>
        ))}
      </div>
      <div className="text-sm text-muted mb-1.5">Hangi kelimelerden?</div>
      <div className="flex flex-wrap gap-2 mb-5">
        <button type="button" disabled={studied.length < 4} aria-pressed={pool === "studied"} onClick={() => setPool("studied")} className={`chip disabled:opacity-50 ${pool === "studied" ? "chip-on" : ""}`}>Çalıştıklarım ({studied.length})</button>
        {LEVELS.map(l => <button key={l.level} type="button" aria-pressed={pool === String(l.level)} onClick={() => setPool(String(l.level) as typeof pool)} className={`chip ${pool === String(l.level) ? "chip-on" : ""}`}>{l.title}</button>)}
      </div>
      <button type="button" onClick={() => { setRunning(true); window.scrollTo({ top: 0 }); }} className="btn btn-primary btn-big w-full">Teste başla</button>
    </section>
  );
}

// ─── Sözlük ─────────────────────────────────────────────────────────────────

const KINDS: { id: string; label: string; test: (w: Word, p: ProgressMap) => boolean }[] = [
  { id: "hepsi", label: "Hepsi", test: () => true },
  { id: "ogrenilen", label: "Öğrendiklerim", test: (w, p) => !!p[w.id]?.known },
  { id: "calisilan", label: "Üzerinde çalıştıklarım", test: (w, p) => isStudied(p[w.id]) && !p[w.id].known },
  { id: "isim", label: "İsim", test: w => w.part_of_speech === "isim" || w.part_of_speech === "özel isim" },
  { id: "fiil", label: "Fiil", test: w => w.part_of_speech === "fiil" },
  { id: "sifat", label: "Sıfat", test: w => w.part_of_speech === "sıfat" },
  { id: "edat", label: "Edat ve zamir", test: w => !["isim", "özel isim", "fiil", "sıfat"].includes(w.part_of_speech) },
  { id: "uyari", label: "Türkçeden yanıltan", test: w => !!w.warn },
];

function Dictionary({ progress, openWord, initial }: { progress: ProgressMap; openWord: (id: number) => void; initial: number | null }) {
  const [query, setQuery] = useState("");
  const [kind, setKind] = useState("hepsi");
  const [byRoot, setByRoot] = useState(false);
  // Kelime adresi geçmişte kalmaz; yoksa geri tuşu aynı pencereyi yeniden açardı
  useEffect(() => { if (initial && wordById.has(initial)) { openWord(initial); goBack("kelimeler/sozluk"); } }, [initial, openWord]);

  const filter = KINDS.find(k => k.id === kind)!;
  const list = useMemo(() => (query.trim() ? searchWords(query, 200) : orderedWords).filter(w => filter.test(w, progress)), [query, filter, progress]);
  const roots = useMemo(() => {
    const groups = new Map<string, Word[]>();
    for (const w of list) if (w.root) groups.set(w.root, [...(groups.get(w.root) ?? []), w]);
    return [...groups].filter(([, g]) => g.length > 1).sort((a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0], "ar"));
  }, [list]);
  const page = usePaged(byRoot ? roots.length : list.length, byRoot ? 20 : 40, `${query}|${kind}|${byRoot}`);

  return (
    <section className="card p-4 sm:p-6">
      <input type="search" value={query} onChange={event => setQuery(event.target.value)} placeholder="Türkçe, Arapça ya da okunuş" aria-label="Sözlükte ara"
        autoComplete="off" autoCapitalize="off" spellCheck={false} className="w-full min-h-11 rounded-xl border border-line bg-cream px-4 text-base outline-none focus:border-leaf" />
      <div className="no-scrollbar flex gap-1.5 overflow-x-auto my-3 -mx-4 px-4 sm:mx-0 sm:px-0 sm:flex-wrap">
        {KINDS.map(k => <button key={k.id} type="button" aria-pressed={kind === k.id} onClick={() => setKind(k.id)} className={`chip ${kind === k.id ? "chip-on" : ""}`}>{k.label}</button>)}
      </div>
      <div className="flex items-center justify-between text-sm text-muted mb-1">
        <span>{byRoot ? `${roots.length} kök ailesi` : `${list.length} kelime`}</span>
        <button type="button" aria-pressed={byRoot} onClick={() => setByRoot(v => !v)} className="btn btn-plain !px-2">{byRoot ? "Liste hâlinde göster" : "Köklere göre grupla"}</button>
      </div>
      {byRoot ? roots.slice(0, page.shown).map(([root, group]) => (
        <details key={root} className="border-b border-line/60">
          <summary className="flex items-center gap-3 py-2.5">
            <Ar word className="text-2xl min-w-[5.5rem] text-bronze">{root}</Ar>
            <span className="flex-1 min-w-0 truncate text-muted text-sm">{group.map(w => w.turkish_meaning.split(" / ")[0]).join(", ")}</span>
            <span className="tag">{group.length}</span><span className="chevron text-muted"><Icon name="asagi" /></span>
          </summary>
          <ul className="ps-3 pb-2">{group.map(w => <WordRow key={w.id} word={w} progress={progress} onOpen={openWord} />)}</ul>
        </details>
      )) : <ul>{list.slice(0, page.shown).map(w => <WordRow key={w.id} word={w} progress={progress} onOpen={openWord} />)}</ul>}
      {(byRoot ? roots.length : list.length) === 0 && <p className="text-muted py-6 text-center">Bu seçimde kelime yok.</p>}
      {page.more && <button type="button" onClick={page.more} className="btn btn-soft w-full mt-3">Daha fazla göster</button>}
    </section>
  );
}
