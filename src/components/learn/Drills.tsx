"use client";
// Alıştırma ekranı: hoca dersleri, tekrar, test ve eksik çalışması aynı ekranı kullanır.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { retryOf, type Drill } from "@/lib/drills";
import { autoSound, playUrls, recitationOf, setAutoSound, stopAudio } from "@/lib/audio";
import { anchorOf, maskScene } from "@/lib/anchors";
import { wordById } from "@/lib/learning";
import { shuffle } from "@/lib/quiz";
import { Ar, Bar, LeaveButton, Listen, Rich, Sheet, SheetClose } from "@/components/ui";
import { AnchorHint, AnchorLine, AnchorQuestion, Picture } from "@/components/learn/MemoryCard";
import { Remedy } from "@/components/learn/Remedy";
import Icon from "@/components/Icon";

/** Yanlış yapılan soru kaç soru sonra, toplam kaç kez sorulur */
const RETRY_GAP = 3;
const MAX_ATTEMPTS = 3;
/** Bu kadar soru üst üste ve çabuk doğruysa, aynı konunun kalan soruları atlanır */
const EASY_RUN = 8;
const EASY_MS = 5000;

/** Resmin sesli okuyucu için karşılığı: anlamı ele vermeyen sahne */
const anchorText = (id: number) => maskScene(anchorOf(id).scene).replaceAll("____", "…");

export type DrillResult = { correct: number; total: number; wrong: Drill[] };
type Entry = { drill: Drill; origin: Drill; attempt: number };

export function DrillRunner({ drills, onAnswer, onFinish, allowSkip = true, teach = true, onLeave, title, canTrim }: {
  drills: Drill[];
  /** Yalnız ilk denemeler bildirilir; tekrar denemeleri öğretmek içindir. cued: hafıza çapasına bakarak cevapladı */
  onAnswer: (drill: Drill, correct: boolean, info: { ms: number; picked: string; cued: boolean }) => void;
  onFinish: (result: DrillResult) => void;
  /** "Bilmiyorum" düğmesi gösterilsin mi */
  allowSkip?: boolean;
  /** Seviye testinde kapalıdır: yanlış soru geri gelmez, konu anlatılmaz */
  teach?: boolean;
  /** Verilirse üst satıra "ara ver" düğmesi konur */
  onLeave?: () => void;
  title?: string;
  /** Rahat giden derste atlanabilecek sorular; verilmezse hiçbir soru atlanmaz */
  canTrim?: (drill: Drill) => boolean;
}) {
  const [queue, setQueue] = useState<Entry[]>(() => drills.map(drill => ({ drill, origin: drill, attempt: 0 })));
  const [index, setIndex] = useState(0);
  const [picked, setPicked] = useState<string | null>(null);
  const [cued, setCued] = useState(false);
  const [score, setScore] = useState<{ correct: number; wrong: Drill[] }>({ correct: 0, wrong: [] });
  const [sound, setSound] = useState(true);
  const [explaining, setExplaining] = useState(false);
  const [note, setNote] = useState("");
  const nextButton = useRef<HTMLButtonElement>(null);
  const shownAt = useRef(Date.now());
  const run = useRef({ count: 0, ms: 0, keys: new Set<string>(), trimmed: false });

  useEffect(() => { setSound(autoSound()); return stopAudio; }, []);

  const entry = queue[index];
  const drill = entry?.drill;
  const word = drill?.wordId ? wordById.get(drill.wordId) : undefined;
  const listening = !!drill?.audio && drill.prompt.includes("Dinle");

  useEffect(() => {
    shownAt.current = Date.now();
    if (listening && drill?.audio) playUrls(drill.audio);
  // Yalnız soru değişince çalınır
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [index]);

  const choose = useCallback((option: string) => {
    if (picked !== null || !entry || !drill) return;
    const correct = option === drill.answer;
    const ms = Date.now() - shownAt.current;
    setPicked(option);
    if (entry.attempt === 0) onAnswer(drill, correct, { ms, picked: option, cued });
    if (drill.kind === "esle") return; // ısınma: puana ve yeniden sormaya girmez
    if (entry.attempt === 0) setScore(s => (correct ? { ...s, correct: s.correct + 1 } : { ...s, wrong: [...s.wrong, drill] }));
    if (!correct) {
      run.current = { ...run.current, count: 0, ms: 0 };
      if (teach && entry.attempt + 1 < MAX_ATTEMPTS) {
        const again: Entry = { drill: retryOf(entry.origin, entry.attempt + 1), origin: entry.origin, attempt: entry.attempt + 1 };
        setQueue(q => { const at = Math.min(q.length, index + 1 + RETRY_GAP); return [...q.slice(0, at), again, ...q.slice(at)]; });
      }
      if (entry.attempt > 0) setExplaining(true); // ikinci kez takılan konu yeniden anlatılır
    } else if (entry.attempt === 0 && !cued) {
      const r = run.current;
      r.count += 1; r.ms += ms; r.keys.add(drill.mistakeKey);
      if (canTrim && !r.trimmed && r.count >= EASY_RUN && r.ms / r.count < EASY_MS) {
        const easy = (e: Entry, i: number) => i > index && e.attempt === 0 && r.keys.has(e.drill.mistakeKey) && canTrim(e.drill);
        const skipped = queue.filter(easy).length;
        if (skipped >= 3) {
          r.trimmed = true;
          setQueue(q => q.filter((e, i) => !easy(e, i)));
          setNote(`Rahat gidiyorsun: bildiğin konulardan ${skipped} soruyu atladım.`);
        }
      }
    }
    const clip = drill.after ?? (listening ? undefined : drill.audio);
    if (sound && clip) playUrls(clip);
  }, [picked, cued, entry, drill, index, queue, onAnswer, canTrim, sound, listening, teach]);

  const next = useCallback(() => {
    stopAudio();
    setExplaining(false);
    if (index + 1 >= queue.length) {
      onFinish({ correct: score.correct, total: score.correct + score.wrong.length, wrong: score.wrong });
      return;
    }
    setPicked(null);
    setCued(false);
    setNote("");
    setIndex(index + 1);
    window.scrollTo({ top: 0 });
  }, [index, queue.length, onFinish, score]);

  useEffect(() => { if (picked !== null) nextButton.current?.focus({ preventScroll: true }); }, [picked]);
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const n = Number(event.key);
      if (drill && !drill.kind && picked === null && n >= 1 && n <= drill.options.length && !(event.target instanceof HTMLInputElement)) choose(drill.options[n - 1]);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [drill, picked, choose]);

  if (!drill) return null;
  const correct = picked === drill.answer;
  // Çubuk yalnız biten konuyla ilerler; yanlış cevap onu geri götürmez
  const total = new Set(queue.map(e => e.origin)).size;
  const left = new Set(queue.slice(picked === null ? index : index + 1).map(e => e.origin)).size;
  const clip = drill.after ?? drill.audio;
  const canCue = teach && !!word && !drill.cue;

  return (
    <div>
      <div className="flex items-center gap-2.5 mb-3">
        {onLeave && <LeaveButton onClick={onLeave} />}
        <div className="flex-1"><Bar value={((total - left) / total) * 100} label="Soru ilerlemesi" /></div>
        <span className="text-muted text-sm tabular-nums">{total - left}/{total}</span>
        <button type="button" aria-pressed={sound} title={sound ? "Cevaptan sonra ses çalınıyor" : "Cevaptan sonra ses kapalı"}
          onClick={() => { setAutoSound(!sound); setSound(!sound); }}
          className={`w-11 h-11 shrink-0 rounded-full flex items-center justify-center text-lg ${sound ? "text-leaf bg-mint" : "text-muted bg-sand"}`}>
          <Icon name={sound ? "ses" : "sessiz"} />
          <span className="sr-only">Cevaptan sonra sesi çal</span>
        </button>
      </div>
      {title && <p className="text-muted text-sm mb-1"><Rich text={title} /></p>}
      {note && <p role="status" className="rounded-xl px-3.5 py-2 mb-3 text-sm bg-honey text-bronze"><Icon name="kandil" /> {note}</p>}

      <h2 className="!font-sans text-lg font-semibold leading-snug mb-3">{entry.attempt > 0 && <span className="tag tag-gold me-2 align-middle">Bir daha</span>}<Rich text={drill.prompt} /></h2>

      {drill.cue && word ? <div className="mb-4"><AnchorQuestion word={word} cue={drill.cue} /></div> : (drill.text || drill.audio || drill.hint) && (
        <div className="card-soft px-4 py-5 text-center mb-4">
          {drill.text && (drill.textArabic ? <QuestionText drill={drill} answered={picked !== null} /> : <span className="block text-2xl font-semibold leading-snug"><Rich text={drill.text} /></span>)}
          {drill.hint && <p className={`text-soft leading-relaxed ${drill.text ? "mt-2" : "text-lg"}`}><Rich text={drill.hint} /></p>}
          {drill.audio && <div className={drill.text || drill.hint ? "mt-3" : ""}><Listen urls={drill.audio} big={!drill.text} /></div>}
        </div>
      )}

      {cued && word && picked === null && <div className="mb-4"><AnchorHint word={word} /></div>}

      {drill.kind === "esle" ? <MatchBoard key={index} drill={drill} sound={sound} onDone={choose} /> : drill.kind === "diz" ? <OrderBoard key={index} drill={drill} picked={picked} onDone={choose} /> : (
        <div className={`grid gap-2.5 ${drill.optionsArabic ? "grid-cols-2" : "sm:grid-cols-2"}`}>
          {drill.options.map(option => (
            <button key={option} type="button" disabled={picked !== null} onClick={() => choose(option)}
              className={`option ${drill.optionsArabic ? "option-ar ar ar-word" : ""}`} lang={drill.optionsArabic ? "ar" : undefined}
              data-state={picked === null ? undefined : option === drill.answer ? "right" : option === picked ? "wrong" : "dim"}>
              {drill.optionsArabic ? option : <Rich text={option} />}
            </button>
          ))}
        </div>
      )}

      {picked === null ? (
        <div className="flex flex-wrap gap-2 mt-3">
          {canCue && !cued && <button type="button" onClick={() => setCued(true)} className="btn btn-soft flex-1 whitespace-nowrap"><Icon name="kandil" /> Çapamı hatırlat</button>}
          {allowSkip && drill.kind !== "esle" && <button type="button" onClick={() => choose("")} className="btn btn-plain flex-1 whitespace-nowrap">Bilmiyorum</button>}
        </div>
      ) : (
        <div role="status" className={`answer-panel mt-4 rounded-2xl border p-4 ${correct ? "bg-ok border-leaf/50" : "bg-no border-brick/50"}`}>
          <div className="flex items-start gap-3">
            <div className={`flex-1 min-w-0 font-bold text-lg flex items-start gap-2 leading-snug ${correct ? "text-leaf-dark" : "text-brick-dark"}`}>
              <span className="text-xl"><Icon name={correct ? "onayDaire" : "carpi"} /></span>
              {drill.kind === "esle" ? <span>{correct ? "Hepsini eşleştirdin" : `${picked} kez karıştı; şimdi tek tek soracağım`}</span>
                : correct ? <span>Doğru</span> : <span>Doğrusu: {drill.optionsArabic ? <Ar word className="text-2xl align-middle">{drill.answer}</Ar> : <Rich text={drill.answer} />}</span>}
            </div>
            {clip && <Listen compact urls={clip} />}
          </div>
          {word && teach ? <AnchorLine word={word} lead={<Explain drill={drill} correct={correct} />} /> : <Explain drill={drill} correct={correct} />}
          {cued && correct && entry.attempt === 0 && <p className="text-sm text-bronze mt-2">Çapaya bakarak bildin; yarın bir de çapasız soracağım.</p>}
          <div className="flex gap-2 mt-3">
            {!correct && teach && drill.kind !== "esle" && <button type="button" onClick={() => setExplaining(true)} className="btn btn-soft btn-big">Yeniden anlat</button>}
            <button ref={nextButton} type="button" onClick={next} className="btn btn-primary btn-big flex-1">
              {index + 1 >= queue.length ? "Bitir" : "Sonraki"} <Icon name="ileri" />
            </button>
          </div>
        </div>
      )}

      <Sheet open={explaining} onClose={() => setExplaining(false)} label="Hoca yeniden anlatıyor">
        <div className="p-4 sm:p-5">
          <div className="flex items-center justify-between gap-3 mb-3"><h2 className="text-2xl font-bold">Bir daha bakalım</h2><SheetClose onClose={() => setExplaining(false)} /></div>
          <Remedy drill={drill} picked={picked ?? ""} />
          <button type="button" onClick={() => setExplaining(false)} className="btn btn-primary btn-big w-full mt-4">Anladım</button>
        </div>
      </Sheet>
    </div>
  );
}

/** Cevabın açıklaması; sorulan Arapça ekranda yoksa yanına yazılır. */
function Explain({ drill, correct }: { drill: Drill; correct: boolean }) {
  const arabic = drill.explainArabic && drill.explainArabic !== drill.text && (correct || drill.explainArabic !== drill.answer) ? drill.explainArabic : null;
  if (!drill.explain && !arabic) return null;
  return (
    <div className="text-soft leading-relaxed mt-1 flex items-start gap-3">
      {drill.explain && <p className="flex-1 min-w-0"><Rich text={drill.explain} /></p>}
      {arabic && <Ar word className="text-2xl shrink-0 !leading-[1.4]">{arabic}</Ar>}
    </div>
  );
}

function QuestionText({ drill, answered }: { drill: Drill; answered: boolean }) {
  const text = drill.text!;
  const size = text.length < 14 ? "text-5xl" : text.length < 40 ? "text-3xl" : "text-2xl";
  if (drill.blank === undefined) return <Ar word={text.length < 22} className={`block ${size}`}>{text}</Ar>;
  return (
    <Ar className={`block ${size}`}>
      {text.split(/\s+/).map((token, i) => (i === drill.blank
        ? <span key={i} className="blank ar-word" data-state={answered ? "right" : undefined} {...(answered ? {} : { role: "img", "aria-label": "boşluk" })}>{answered ? drill.answer : "\u00A0"}</span>
        : <span key={i}> {token} </span>))}
    </Ar>
  );
}

/** Kart resimlerini kelimeleriyle eşleştirme: önce birine, sonra ötekine dokunulur. */
function MatchBoard({ drill, sound, onDone }: { drill: Drill; sound: boolean; onDone: (answer: string) => void }) {
  const words = useMemo(() => drill.pairs!.map(id => wordById.get(id)!), [drill]);
  const right = useMemo(() => shuffle(words), [words]);
  const [chosen, setChosen] = useState<{ side: "resim" | "kelime"; id: number } | null>(null);
  const [done, setDone] = useState<number[]>([]);
  const [miss, setMiss] = useState<{ resim: number; kelime: number } | null>(null);
  const slips = useRef(0);
  const pick = (side: "resim" | "kelime", id: number) => {
    setMiss(null);
    if (!chosen || chosen.side === side) { setChosen(chosen?.id === id ? null : { side, id }); return; }
    setChosen(null);
    if (chosen.id !== id) {
      slips.current += 1;
      setMiss(side === "resim" ? { resim: id, kelime: chosen.id } : { resim: chosen.id, kelime: id });
      return;
    }
    const clip = recitationOf(wordById.get(id)!.arabic);
    if (sound && clip) playUrls(clip);
    const next = [...done, id];
    setDone(next);
    if (next.length === words.length) onDone(slips.current <= 1 ? drill.answer : String(slips.current));
  };
  const state = (side: "resim" | "kelime", id: number) => (done.includes(id) ? "done" : miss?.[side] === id ? "wrong" : chosen?.side === side && chosen.id === id ? "chosen" : undefined);
  return (
    <div className="grid grid-cols-2 gap-3">
      <div className="grid gap-2.5">
        {words.map(word => (
          <button key={word.id} type="button" disabled={done.includes(word.id)} onClick={() => pick("resim", word.id)} className="match" data-state={state("resim", word.id)}
            aria-label={done.includes(word.id) ? word.turkish_meaning : `Resim: ${anchorText(word.id)}`}>
            <Picture word={word} />
            {done.includes(word.id) && <span className="absolute inset-x-0 bottom-0 px-1.5 py-0.5 bg-leaf text-paper text-sm font-semibold leading-tight"><Rich text={word.turkish_meaning.split(" / ")[0]} /></span>}
          </button>
        ))}
      </div>
      <div className="grid gap-2.5">
        {right.map(word => (
          <button key={word.id} type="button" disabled={done.includes(word.id)} onClick={() => pick("kelime", word.id)} className="match ar ar-word text-3xl" lang="ar" data-state={state("kelime", word.id)}>{word.arabic}</button>
        ))}
      </div>
    </div>
  );
}

/** Kelimeleri sırasıyla dokunarak ayeti kurma */
function OrderBoard({ drill, picked, onDone }: { drill: Drill; picked: string | null; onDone: (answer: string) => void }) {
  const [placed, setPlaced] = useState<number[]>([]);
  const tokens = drill.answer.split(" ");
  const put = (i: number) => {
    const next = [...placed, i];
    setPlaced(next);
    if (next.length === drill.options.length) onDone(next.map(n => drill.options[n]).join(" "));
  };
  return (
    <div dir="rtl" lang="ar">
      <div className="min-h-[4.6rem] rounded-2xl border-2 border-dashed border-line p-2.5 flex flex-wrap gap-2 mb-3" aria-label="Dizdiğin sıra">
        {placed.map((option, at) => (
          <button key={option} type="button" disabled={picked !== null} onClick={() => setPlaced(list => list.filter(i => i !== option))}
            className="tile ar ar-word" data-state={picked === null ? undefined : drill.options[option] === tokens[at] ? "right" : "wrong"}>{drill.options[option]}</button>
        ))}
        {!placed.length && <span dir="ltr" className="m-auto text-muted text-sm" lang="tr">Sağdan başlayarak kelimelere sırayla dokun</span>}
      </div>
      {picked === null && (
        <div className="flex flex-wrap justify-center gap-2">
          {drill.options.map((option, i) => (
            <button key={i} type="button" disabled={placed.includes(i)} onClick={() => put(i)} className="tile ar ar-word" data-used={placed.includes(i) ? "" : undefined}>{option}</button>
          ))}
        </div>
      )}
    </div>
  );
}
