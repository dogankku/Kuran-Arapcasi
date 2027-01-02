"use client";
// Kur'an: okuma ekranına geçiş, kısa sureler (kelime kelime) ve ayet analizleri.
import { useEffect, useMemo, useState } from "react";
import { surahs } from "@/data/surahs";
import { sentenceAnalyses } from "@/data/sentences";
import { SENTENCE_WORDS } from "@/data/generated/sentenceWords";
import type { ProgressMap, Surah } from "@/data/types";
import { DEFAULT_RECITER, RECITERS, RECITER_STORAGE_KEY, ayahUrl, playUrls, stopAudio } from "@/lib/audio";
import { sentenceById, stepOf } from "@/lib/tutor";
import { sentenceDrills } from "@/lib/drills";
import { readablePassages } from "@/lib/plan";
import { walkPath } from "@/lib/habits";
import { percent } from "@/lib/learning";
import { readPlace } from "@/lib/quranPlace";
import type { Learner } from "@/components/app/useLearner";
import type { Route } from "@/components/app/route";
import { Tabs } from "@/components/app/Tabs";
import { LEVEL_NAME } from "@/components/app/GrammarSection";
import { DrillRunner, type DrillResult } from "@/components/learn/Drills";
import { SentenceBody } from "@/components/learn/Lessons";
import { PassageView } from "@/components/learn/Passage";
import { PathWalk } from "@/components/learn/PathWalk";
import { PASS } from "@/components/learn/Session";
import { Ar, Bar, Empty, LeaveButton, Rich, useStudyScreen } from "@/components/ui";
import Icon from "@/components/Icon";
import { BASE_PATH } from "@/lib/asset";

/** Sure metnindeki kelimelerin öğrenilen payı (tekrarlar dahil) */
function surahShare(id: number, progress: ProgressMap): number {
  const ids = SENTENCE_WORDS[`q${id}`] ?? [];
  return ids.length ? ids.filter(word => progress[word]?.known).length / ids.length : 0;
}

export function QuranSection({ learner, route }: { learner: Learner; route: Route }) {
  const tab = ["anla", "sureler", "ayetler"].includes(route.tab) ? route.tab : "oku";
  return (
    <>
      <Tabs base="kuran" active={tab} label="Kur'an bölümleri" items={[{ id: "oku", label: "Oku" }, { id: "anla", label: "Anlama" }, { id: "sureler", label: "Sureler" }, { id: "ayetler", label: "Ayet analizi" }]} />
      {tab === "oku" && <Read progress={learner.progress} />}
      {tab === "anla" && <Readable learner={learner} />}
      {tab === "sureler" && (route.item ? <SurahView key={route.item} id={Number(route.item)} learner={learner} /> : <SurahList progress={learner.progress} />)}
      {tab === "ayetler" && (route.item ? <Analysis key={route.item} id={Number(route.item)} learner={learner} /> : <AnalysisList learner={learner} />)}
    </>
  );
}

/** Çalışılan kelimelerle anlaşılabilecek ayetler, birer birer */
function Readable({ learner }: { learner: Learner }) {
  const { progress, habits } = learner;
  const list = useMemo(() => readablePassages(progress, habits), [progress, habits]);
  const understood = Object.values(habits.passages).filter(rate => rate === 2).length;
  const [skipped, setSkipped] = useState(0);
  const passage = list[skipped % Math.max(1, list.length)];
  if (!passage) {
    return <Empty icon="kitap" title="Henüz anlayabileceğin bir ayet yok">Kelime çalıştıkça, kelimelerinin çoğunu bildiğin ayetler burada açılır. Fâtiha kelimelerinden sonra ilk ayetler gelir. <a href="#kelimeler/dersler" className="text-leaf underline">Kelime derslerine git</a></Empty>;
  }
  return (
    <section className="card p-4 sm:p-6 max-w-2xl mx-auto">
      <div className="flex items-baseline justify-between gap-3 mb-2">
        <h2 className="text-2xl font-bold">Bu ayeti anlayabilirsin</h2>
        <span className="text-muted text-sm whitespace-nowrap">{understood > 0 ? `${understood} ayet anlaşıldı` : `${list.length} ayet hazır`}</span>
      </div>
      <PassageView key={`${passage.surah}:${passage.ayah}`} surah={passage.surah} ayah={passage.ayah} onRate={(rate, ms) => {
        learner.setHabits(h => ({ ...h, passages: { ...h.passages, [`${passage.surah}:${passage.ayah}`]: rate } }));
        if (rate !== 1) learner.answerSkill("ayet", rate === 2, ms);
        setSkipped(0);
        window.scrollTo({ top: 0 });
      }} />
      {list.length > 1 && <button type="button" onClick={() => setSkipped(n => n + 1)} className="btn btn-plain w-full mt-2">Başka bir ayet göster</button>}
    </section>
  );
}

function Read({ progress }: { progress: ProgressMap }) {
  const [place, setPlace] = useState<ReturnType<typeof readPlace>>(null);
  useEffect(() => setPlace(readPlace()), []);
  return (
    <div className="grid gap-4">
      <section className="card p-4 sm:p-6">
        <h2 className="text-3xl font-bold mb-3">Kur&apos;an Oku</h2>
        {place ? <a href={place.href} className="btn btn-primary btn-big w-full">Devam et: {place.name}, {place.ayah}. ayet</a> : <a href={`${BASE_PATH}/hatim/#1`} className="btn btn-primary btn-big w-full">Fâtiha&apos;dan başla</a>}
        <a href={`${BASE_PATH}/hatim/#sec`} className="btn btn-plain w-full mt-1 mb-2">{place ? "Başka sure seç" : "Sure seç"}</a>
        <ul className="grid gap-2 text-soft leading-relaxed">
          <li><Icon name="ses" className="text-leaf" /> Hafızı dinlerken okunan kelime işaretlenir.</li>
          <li><Icon name="ayet" className="text-leaf" /> Bir kelimeye dokun: anlamı, kökü ve dil bilgisi çözümlemesi açılır.</li>
          <li><Icon name="onayDaire" className="text-leaf" /> Öğrendiğin kelimelerin altı çizilir; ne kadarını anladığını görürsün.</li>
          <li><Icon name="mikrofon" className="text-leaf" /> Ben okuyayım: ezberden okurken yanlış ve atlanan kelimeleri gösterir.</li>
        </ul>
      </section>
      <SurahList progress={progress} />
    </div>
  );
}

function SurahList({ progress }: { progress: ProgressMap }) {
  return (
    <section>
      <h2 className="text-2xl font-bold mb-1">Namazda okuduğun sureler</h2>
      <p className="text-muted text-sm mb-3">Her kelimenin anlamı ve cümledeki görevi. Çubuk, suredeki kelimelerin ne kadarını öğrendiğini gösterir.</p>
      <ul className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
        {surahs.map(s => {
          const share = surahShare(s.id, progress);
          return (
            <li key={s.id}>
              <a href={`#kuran/sureler/${s.id}`} className="card block p-4 no-underline text-ink">
                <span className="flex items-center justify-between gap-2"><span className="font-semibold text-lg">{s.name}</span><Ar className="text-2xl !leading-[1.4] text-bronze">{s.arabicName}</Ar></span>
                <span className="block text-muted text-sm mb-2">{s.turkishName} · {s.totalVerses} ayet</span>
                <Bar value={share * 100} label={`${s.name} kelimeleri`} />
                <span className="block text-muted text-xs mt-1">kelimelerinin {percent(share)} kadarı öğrenildi</span>
              </a>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function SurahView({ id, learner }: { id: number; learner: Learner }) {
  const surah: Surah | undefined = surahs.find(s => s.id === id);
  const [walk, setWalk] = useState<{ recall: boolean } | null>(null);
  const path = learner.habits.paths[id];
  useStudyScreen(!!walk);
  const [reciter, setReciter] = useState(DEFAULT_RECITER);
  const [playing, setPlaying] = useState<number | null>(null);
  const [details, setDetails] = useState(false);
  useEffect(() => {
    try { const saved = localStorage.getItem(RECITER_STORAGE_KEY); if (RECITERS.some(r => r.id === saved)) setReciter(saved!); } catch { /* kayıt kapalı */ }
    return stopAudio;
  }, []);
  if (!surah) return <Empty title="Bu sure burada yok"><a href="#kuran/sureler" className="text-leaf underline">Surelere dön</a></Empty>;

  const play = (from: number, to = surah.verses.length) => {
    const verses = surah.verses.slice(from - 1, to);
    playUrls(verses.map(v => ayahUrl(surah.id, v.number, reciter)), () => setPlaying(null), i => setPlaying(verses[i].number));
  };
  const pick = (value: string) => {
    stopAudio(); setPlaying(null); setReciter(value);
    try { localStorage.setItem(RECITER_STORAGE_KEY, value); } catch { /* kayıt kapalı */ }
  };
  if (walk) {
    const close = () => { setWalk(null); window.scrollTo({ top: 0 }); };
    return (
      <article className="session">
        <div className="flex items-center gap-1 mb-2"><LeaveButton onClick={close} label="Sureye dön" /><h2 className="text-2xl font-bold">{surah.name} hafıza yolu</h2></div>
        <PathWalk surah={id} recall={walk.recall} onFinish={(slips, stations) => {
          learner.setHabits(h => walkPath(h, id, slips, stations));
          learner.answerSkill("ayet", slips.length <= stations / 3);
          close();
        }} />
      </article>
    );
  }
  return (
    <article className="card p-4 sm:p-6">
      <a href="#kuran/sureler" className="chip mb-3"><Icon name="geri" /> Sureler</a>
      <div className="flex items-center justify-between gap-3"><h2 className="text-3xl font-bold">{surah.name}</h2><Ar className="text-3xl text-bronze">{surah.arabicName}</Ar></div>
      <p className="text-soft leading-relaxed mb-3"><Rich text={surah.theme} /></p>
      <div className="flex flex-wrap items-center gap-2 mb-4">
        <button type="button" onClick={() => (playing ? stopAudio() : play(1))} className="btn btn-primary"><Icon name={playing ? "duraklat" : "play"} /> {playing ? "Durdur" : "Sureyi dinle"}</button>
        <label className="chip !pe-1"><span className="sr-only">Okuyucu</span>
          <select value={reciter} onChange={event => pick(event.target.value)} className="bg-transparent outline-none min-h-9 text-base">{RECITERS.map(r => <option key={r.id} value={r.id}>{r.name}</option>)}</select>
        </label>
        <button type="button" aria-pressed={details} onClick={() => setDetails(v => !v)} className={`chip ${details ? "chip-on" : ""}`}>Dil bilgisi notları</button>
      </div>
      <div className="card-soft p-4 mb-4">
        <h3 className="text-xl font-bold"><Icon name="cami" className="text-leaf" /> Hafıza yolu</h3>
        <p className="text-soft leading-snug mt-1 mb-3">{path ? "Yolun hazır. Duraklara bakıp ayetleri sırasıyla hatırla." : "Her ayeti hayalindeki bir yolun durağına bırak; yolu yürüyünce ayetler sırasıyla gelir."}</p>
        <div className="flex gap-2">
          <button type="button" onClick={() => { setWalk({ recall: !!path }); window.scrollTo({ top: 0 }); }} className="btn btn-primary flex-1 !px-3">{path ? "Yolu yürü" : "Yolu kur"}</button>
          {path && <button type="button" onClick={() => { setWalk({ recall: false }); window.scrollTo({ top: 0 }); }} className="btn btn-soft !px-3">Duraklara yeniden bak</button>}
        </div>
      </div>
      <ol className="grid gap-3">
        {surah.verses.map(verse => (
          <li key={verse.number} className={`card-soft p-3.5 ${playing === verse.number ? "!border-leaf !bg-ok" : ""}`}>
            <div className="flex items-start gap-3">
              <button type="button" onClick={() => (playing === verse.number ? stopAudio() : play(verse.number, verse.number))} aria-label={`${verse.number}. ayeti dinle`}
                className="w-11 h-11 shrink-0 rounded-full border border-gold text-bronze font-semibold flex items-center justify-center">{playing === verse.number ? <Icon name="duraklat" /> : verse.number}</button>
              <p className="flex-1 min-w-0 text-soft leading-relaxed pt-2"><Rich text={verse.turkish} /></p>
            </div>
            <ul dir="rtl" className="flex flex-wrap gap-2 mt-2">
              {verse.words.map((w, i) => (
                <li key={i} className={`rounded-xl bg-paper border border-line px-2.5 pt-0.5 pb-1.5 text-center ${details ? "flex-1 basis-32" : ""}`}>
                  <Ar word className="block text-2xl">{w.arabic}</Ar>
                  <div dir="ltr">
                    <div className="text-sm font-medium leading-snug"><Rich text={w.meaning} /></div>
                    {details && <div className="text-bronze text-xs mt-0.5"><Rich text={w.role} /></div>}
                    {details && w.note && <div className="text-muted text-xs mt-0.5 leading-snug"><Rich text={w.note} /></div>}
                  </div>
                </li>
              ))}
            </ul>
          </li>
        ))}
      </ol>
    </article>
  );
}

const analysisDone = (learner: Learner, id: number) => !!learner.tutor.done[`s:${id}`];

function AnalysisList({ learner }: { learner: Learner }) {
  return (
    <div className="grid gap-4">
      <p className="text-muted leading-relaxed">Bir ayeti parçalarına ayırıp nasıl kurulduğunu gör. Soldaki işaret, hoca dersinde tamamladıklarını gösterir.</p>
      {([1, 2, 3] as const).map(level => (
        <section key={level} className="card px-4 py-3">
          <h2 className="text-xl font-bold mb-1">{LEVEL_NAME[level]}</h2>
          <ul>
            {sentenceAnalyses.filter(s => s.level === level).map(s => (
              <li key={s.id}>
                <a href={`#kuran/ayetler/${s.id}`} className="flex items-center gap-3 py-2 border-b border-line/50 no-underline text-ink">
                  <span className={analysisDone(learner, s.id) ? "text-leaf text-lg" : "text-gold text-lg"}><Icon name={analysisDone(learner, s.id) ? "onayDaire" : "ayet"} /></span>
                  <span className="flex-1 min-w-0"><span className="block">{s.title}</span><Ar className="block text-xl !leading-[1.6] text-muted truncate">{s.arabic}</Ar></span>
                </a>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

function Analysis({ id, learner }: { id: number; learner: Learner }) {
  const sentence = sentenceById.get(id);
  const [phase, setPhase] = useState<"read" | "drill" | "result">("read");
  const [result, setResult] = useState<DrillResult | null>(null);
  const drills = useMemo(() => (sentence ? sentenceDrills(sentence) : []), [sentence]);
  useStudyScreen(phase === "drill");
  if (!sentence) return <Empty title="Böyle bir analiz yok"><a href="#kuran/ayetler" className="text-leaf underline">Listeye dön</a></Empty>;
  const next = sentenceAnalyses[sentenceAnalyses.indexOf(sentence) + 1];
  const top = () => window.scrollTo({ top: 0 });
  return (
    <article className="card p-4 sm:p-6">
      <a href="#kuran/ayetler" className="chip mb-3"><Icon name="geri" /> Ayet analizleri</a>
      <h2 className="text-2xl font-bold mb-3">{sentence.title}</h2>
      {phase === "read" && <><SentenceBody sentence={sentence} /><button type="button" onClick={() => { setPhase("drill"); top(); }} className="btn btn-primary btn-big w-full mt-5">Kendini sına</button></>}
      {phase === "drill" && (
        <DrillRunner drills={drills} onAnswer={(d, ok, info) => learner.answerDrill(d, ok, info, stepOf(`s:${id}`))}
          onFinish={r => { const step = stepOf(`s:${id}`); if (step && r.correct / r.total >= PASS) learner.stepDone(step, r.correct / r.total, false); setResult(r); setPhase("result"); top(); }} />
      )}
      {phase === "result" && result && (
        <div className="text-center py-4">
          <div className="text-5xl text-leaf"><Icon name="onayDaire" /></div>
          <div className="text-2xl font-bold mt-1 mb-4">{result.correct}/{result.total} doğru</div>
          {next && <a href={`#kuran/ayetler/${next.id}`} className="btn btn-primary btn-big">Sonraki: {next.title}</a>}
        </div>
      )}
    </article>
  );
}
