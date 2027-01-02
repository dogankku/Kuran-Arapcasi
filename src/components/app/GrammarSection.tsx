"use client";
// Gramer: müfredat sırasıyla konular ve kelime kalıpları.
import { useMemo, useState } from "react";
import { grammarTopics } from "@/data/grammar";
import { morphPatterns } from "@/data/morphology";
import type { GrammarTopic, Level } from "@/data/types";
import { grammarById, grammarDrills, stepOf } from "@/lib/tutor";
import type { Learner } from "@/components/app/useLearner";
import type { Route } from "@/components/app/route";
import { Tabs } from "@/components/app/Tabs";
import { DrillRunner, type DrillResult } from "@/components/learn/Drills";
import { GrammarBody } from "@/components/learn/Lessons";
import { PASS } from "@/components/learn/Session";
import { Ar, Empty, Listen, Rich } from "@/components/ui";
import Icon from "@/components/Icon";

export const LEVEL_NAME: Record<Level, string> = { 1: "Temel", 2: "Orta", 3: "İleri" };

export function GrammarSection({ learner, route }: { learner: Learner; route: Route }) {
  const tab = route.tab === "kaliplar" ? "kaliplar" : "konular";
  return (
    <>
      <Tabs base="gramer" active={tab} label="Gramer bölümleri" items={[{ id: "konular", label: `Konular (${grammarTopics.length})` }, { id: "kaliplar", label: "Kelime kalıpları" }]} />
      {tab === "kaliplar" ? <Patterns /> : route.item ? <Topic key={route.item} id={Number(route.item)} learner={learner} /> : <Topics learner={learner} />}
    </>
  );
}

const topicDone = (learner: Learner, id: number) => !!learner.tutor.done[`g:${id}`];

function Topics({ learner }: { learner: Learner }) {
  const next = grammarTopics.find(g => !topicDone(learner, g.id));
  return (
    <div className="grid gap-4">
      <p className="text-muted leading-relaxed">Her konu bir öncekinin üzerine kurulur. Örneklerin tamamı Kur&apos;an&apos;dandır; önce namaz surelerinden bildiğin ifadeler gelir.</p>
      {([1, 2, 3] as Level[]).map(level => {
        const topics = grammarTopics.filter(g => g.level === level);
        return (
          <details key={level} open={level === (next?.level ?? 1)} className="card px-4 py-3">
            <summary className="flex items-center gap-3 py-1">
              <span className="flex-1 font-display font-bold text-xl">{LEVEL_NAME[level]}</span>
              <span className="text-muted text-sm">{topics.filter(g => topicDone(learner, g.id)).length}/{topics.length} tamam</span>
              <span className="chevron text-muted"><Icon name="asagi" /></span>
            </summary>
            <ol className="mt-1">
              {topics.map(g => (
                <li key={g.id}>
                  <a href={`#gramer/konular/${g.id}`} className={`flex items-center gap-3 px-2 py-2.5 rounded-xl border-b border-line/50 no-underline text-ink ${g === next ? "bg-mint" : ""}`}>
                    <span className={topicDone(learner, g.id) || g === next ? "text-leaf text-lg" : "text-gold text-lg"}><Icon name={topicDone(learner, g.id) ? "onayDaire" : g === next ? "play" : "ayet"} /></span>
                    <span className="flex-1 min-w-0"><Rich text={g.title} /></span>
                    <Ar className="hidden sm:block text-xl !leading-[1.5] text-muted max-w-[14rem] truncate">{g.example_arabic}</Ar>
                  </a>
                </li>
              ))}
            </ol>
          </details>
        );
      })}
    </div>
  );
}

function Topic({ id, learner }: { id: number; learner: Learner }) {
  const topic = grammarById.get(id);
  const [phase, setPhase] = useState<"read" | "drill" | "result">("read");
  const [result, setResult] = useState<DrillResult | null>(null);
  const [round, setRound] = useState(0);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const drills = useMemo(() => (topic ? grammarDrills(topic) : []), [topic, round]);
  if (!topic) return <Empty title="Böyle bir konu yok"><a href="#gramer/konular" className="text-leaf underline">Konulara dön</a></Empty>;
  const at = grammarTopics.indexOf(topic);
  const next: GrammarTopic | undefined = grammarTopics[at + 1];
  const top = () => window.scrollTo({ top: 0 });
  const finish = (r: DrillResult) => {
    const step = stepOf(`g:${topic.id}`);
    if (step && r.total && r.correct / r.total >= PASS) learner.stepDone(step, r.correct / r.total, false);
    setResult(r); setPhase("result"); top();
  };
  return (
    <article className="card p-4 sm:p-6">
      <div className="flex items-center justify-between gap-2 mb-3">
        {phase === "read" ? <a href="#gramer/konular" className="chip"><Icon name="geri" /> Konular</a> : <button type="button" onClick={() => { setPhase("read"); top(); }} className="chip"><Icon name="geri" /> Anlatım</button>}
        <span className="text-muted text-sm">{LEVEL_NAME[topic.level]} · {at + 1}/{grammarTopics.length}</span>
      </div>
      <h2 className="text-3xl font-bold leading-tight mb-3"><Rich text={topic.title} /></h2>
      {phase === "read" && (
        <>
          <GrammarBody topic={topic} />
          <button type="button" onClick={() => { setRound(n => n + 1); setPhase("drill"); top(); }} className="btn btn-primary btn-big w-full mt-5">Alıştırma yap</button>
          {next && <a href={`#gramer/konular/${next.id}`} className="btn btn-plain w-full mt-1"><span>Sonraki konu: <Rich text={next.title} /></span></a>}
        </>
      )}
      {phase === "drill" && <DrillRunner key={round} drills={drills} onAnswer={(d, ok) => learner.answerDrill(d, ok, stepOf(`g:${topic.id}`))} onFinish={finish} />}
      {phase === "result" && result && (
        <div className="text-center py-4">
          <div className="text-5xl text-leaf"><Icon name={result.correct / result.total >= PASS ? "onayDaire" : "tekrarOk"} /></div>
          <div className="text-2xl font-bold mt-1 mb-4">{result.correct}/{result.total} doğru</div>
          <div className="grid gap-2 max-w-md mx-auto">
            {next && <a href={`#gramer/konular/${next.id}`} className="btn btn-primary btn-big"><span>Sonraki konu: <Rich text={next.title} /></span></a>}
            <button type="button" onClick={() => { setResult(null); setRound(n => n + 1); setPhase("drill"); }} className="btn btn-soft">Bir tur daha</button>
          </div>
        </div>
      )}
    </article>
  );
}

function Patterns() {
  return (
    <div className="grid gap-4">
      <p className="text-muted leading-relaxed">Arapçada kök anlamı, kalıp görevi taşır. Kalıbı tanırsan, kökünü bildiğin bir kelimeyi ilk görüşte çözebilirsin.</p>
      <div className="grid md:grid-cols-2 gap-4">
        {morphPatterns.map(p => (
          <section key={p.id} className="card p-4">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-xl font-bold leading-tight"><Rich text={p.name} /></h2>
              <Ar word className="text-3xl text-leaf shrink-0">{p.patternArabic}</Ar>
            </div>
            <p className="text-sm text-soft leading-relaxed mt-1 mb-2"><Rich text={p.description} /></p>
            <ul>
              {p.examples.map(e => (
                <li key={e.arabic} className="flex items-center gap-3 py-1.5 border-t border-line/60">
                  <Ar word className="text-2xl min-w-[5rem]">{e.arabic}</Ar>
                  <span className="flex-1 min-w-0"><span className="block"><Rich text={e.meaning} /></span><span className="block text-muted text-xs">{e.transliteration} · <bdi className="ar-in">{e.root}</bdi></span></span>
                  <Listen compact text={e.arabic} />
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </div>
  );
}
