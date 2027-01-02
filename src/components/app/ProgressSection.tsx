"use client";
// İlerleme: kapsam, kademeler, tekrar takvimi, rütbeler, yedek ve uygulama bilgisi.
import { useEffect, useMemo, useRef, useState } from "react";
import { coverageOf, knownIds, levelProgress, percent, reviewForecast, studiedIds } from "@/lib/learning";
import { backupFile, lastBackupAt, markBackup, readBackup } from "@/lib/storage";
import { RANKS, getNextRank, getRank } from "@/data/ranks";
import { APP_VERSION, BUILD_DATE, CHANGELOG } from "@/data/version";
import type { Learner } from "@/components/app/useLearner";
import { Forecast } from "@/components/app/WordsSection";
import { isAppleTouch, isStandalone } from "@/components/app/InstallTip";
import { Ar, Bar, Ring } from "@/components/ui";
import Icon from "@/components/Icon";

export function ProgressSection({ learner }: { learner: Learner }) {
  const { progress, streak, today } = learner;
  const known = useMemo(() => knownIds(progress), [progress]);
  const studied = useMemo(() => studiedIds(progress), [progress]);
  const levels = levelProgress(progress);
  const week = reviewForecast(progress, 7, today || undefined);
  const rank = getRank(known.length);
  const next = getNextRank(known.length);
  const share = coverageOf(known);
  return (
    <div className="grid gap-4">
      <section className="card p-4 sm:p-6">
        <div className="flex items-center gap-4">
          <Ring known={share} studied={coverageOf(studied)} text={percent(share)} size={112} />
          <dl className="grid gap-1.5">
            <div><dt className="inline text-muted">Öğrenilen: </dt><dd className="inline font-semibold">{known.length} kelime</dd></div>
            <div><dt className="inline text-muted">Yolda: </dt><dd className="inline font-semibold">{studied.length - known.length} kelime</dd></div>
            <div><dt className="inline text-muted">Günlük seri: </dt><dd className="inline font-semibold">{streak.currentStreak} gün</dd><dd className="inline text-muted"> (en uzun {streak.longestStreak})</dd></div>
            <div><dt className="inline text-muted">Bugün: </dt><dd className="inline font-semibold">{streak.todayCount} cevap</dd></div>
          </dl>
        </div>
        <details className="mt-4 text-sm">
          <summary className="text-leaf font-medium min-h-9 flex items-center gap-1.5">Bu oran ne demek? <span className="chevron"><Icon name="asagi" /></span></summary>
          <p className="text-muted leading-relaxed">
            Kur&apos;an metninde yaklaşık 77.800 kelime gövdesi var. Oran, öğrendiğin kelimelerin bunların kaç tanesini karşıladığıdır. Kelimeyi tanımak ayeti tam anlamak değildir: çekim ve cümle yapısı için gramer konuları, bağlam için meal ve tefsir gerekir.
            Bir kelime, iki ayrı gün doğru bilinince öğrenilmiş sayılır. Açık yeşil yay, çalışmaya başladığın kelimelerdir.
          </p>
        </details>
      </section>

      <section className="card p-4 sm:p-6">
        <h2 className="text-2xl font-bold mb-3">Kademeler</h2>
        <ul className="grid gap-3.5">
          {levels.map(l => (
            <li key={l.level}>
              <div className="flex items-baseline justify-between gap-2 mb-1"><span className="font-semibold">{l.level}. {l.title}</span><span className="text-muted text-sm tabular-nums">{l.known}/{l.total}</span></div>
              <Bar value={(l.known / l.total) * 100} label={l.title} />
              <div className="text-muted text-sm mt-1">Bitince Kur&apos;an metninin {percent(l.share)} kadarı</div>
            </li>
          ))}
        </ul>
      </section>

      {week.some(n => n > 0) && <Forecast week={week} />}

      <section className="card p-4 sm:p-6">
        <div className="flex items-center gap-3.5">
          <span className="w-12 h-12 shrink-0 rounded-2xl bg-leaf text-[#D9B66A] text-2xl flex items-center justify-center"><Icon name={rank.icon} /></span>
          <div className="flex-1 min-w-0">
            <div className="flex items-baseline justify-between gap-2"><b className="text-lg">{rank.title}</b><Ar className="text-xl !leading-[1.4] text-bronze">{rank.arabic}</Ar></div>
            {next && <><Bar value={((known.length - rank.min) / (next.min - rank.min)) * 100} tone="gold" label="Sonraki rütbe" /><div className="text-muted text-sm mt-1">{next.title} için {next.min - known.length} kelime</div></>}
          </div>
        </div>
        <details className="mt-3">
          <summary className="text-leaf font-medium text-sm min-h-9 flex items-center gap-1.5">Bütün rütbeler <span className="chevron"><Icon name="asagi" /></span></summary>
          <ol>
            {RANKS.map(r => (
              <li key={r.min} className={`flex items-start gap-3 py-2 border-b border-line/50 ${known.length >= r.min ? "" : "text-muted"}`}>
                <span className={`text-xl ${known.length >= r.min ? "text-leaf" : "text-gold"}`}><Icon name={r.icon} /></span>
                <span className="flex-1"><b>{r.title}</b> <span className="text-sm">({r.min} kelime)</span><span className="block text-sm">{r.desc}</span></span>
              </li>
            ))}
          </ol>
        </details>
      </section>

      <Backup learner={learner} />
      <About />
    </div>
  );
}

function Backup({ learner }: { learner: Learner }) {
  const input = useRef<HTMLInputElement>(null);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [last, setLast] = useState<string | null>(null);
  useEffect(() => setLast(lastBackupAt()), []);

  const saved = () => { markBackup(); setLast(new Date().toISOString()); setMessage({ ok: true, text: "Yedek dosyası hazır. Başka cihazda ya da ana ekrandaki uygulamada “Yedeği yükle” ile açabilirsin." }); };
  const save = async () => {
    const file = backupFile(learner.snapshot);
    // iPhone'da indirme yerine paylaşma penceresi açılır: "Dosyalara Kaydet"
    if (isAppleTouch() && navigator.canShare?.({ files: [file] })) {
      try { await navigator.share({ files: [file], title: "Ayet Hafızası yedeği" }); saved(); return; }
      catch (error) { if ((error as Error).name === "AbortError") return; }
    }
    const url = URL.createObjectURL(file);
    const link = document.createElement("a");
    link.href = url; link.download = file.name; link.click();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
    saved();
  };
  const load = async (file: File | undefined) => {
    if (!file) return;
    try {
      const { snapshot, date } = readBackup(await file.text());
      const count = Object.keys(snapshot.progress).length;
      const when = date ? new Date(date).toLocaleDateString("tr-TR") : "tarihi bilinmeyen";
      if (!window.confirm(`${when} yedeğinde ${count} kelimenin kaydı var. Bu cihazdaki kayıt bununla değiştirilsin mi?`)) return;
      learner.replace(snapshot);
      setMessage({ ok: true, text: `${count} kelimelik kayıt yüklendi.` });
    } catch (error) {
      setMessage({ ok: false, text: (error as Error).message });
    } finally {
      if (input.current) input.current.value = "";
    }
  };
  return (
    <section className="card p-4 sm:p-6">
      <h2 className="text-2xl font-bold">Kayıt ve yedek</h2>
      <p className="text-muted leading-relaxed mt-1 mb-4">
        İlerlemen yalnız bu tarayıcıda durur. Telefonu değiştirmeden ya da tarayıcı verilerini silmeden önce yedek al. {last ? `Son yedek: ${new Date(last).toLocaleDateString("tr-TR")}.` : "Henüz yedek almadın."}
      </p>
      <div className="grid sm:grid-cols-2 gap-2">
        <button type="button" onClick={save} className="btn btn-primary"><Icon name="indir" /> Yedek al</button>
        <button type="button" onClick={() => input.current?.click()} className="btn btn-outline"><Icon name="yukle" /> Yedeği yükle</button>
        <input ref={input} type="file" accept=".json,application/json" className="sr-only" aria-label="Yedek dosyası" tabIndex={-1} onChange={event => load(event.target.files?.[0])} />
      </div>
      {message && <p role="status" className={`text-sm mt-3 ${message.ok ? "text-leaf" : "text-brick-dark"}`}>{message.text}</p>}
      <InstallHelp />
      <label className="block mt-5">
        <span className="text-sm text-muted">Hoca sana nasıl seslensin?</span>
        <input value={learner.name} onChange={event => learner.setName(event.target.value)} maxLength={40} placeholder="Adın" autoComplete="given-name"
          className="mt-1 w-full min-h-11 rounded-xl border border-line bg-cream px-4 text-base outline-none focus:border-leaf" />
      </label>
    </section>
  );
}

function InstallHelp() {
  const [show, setShow] = useState(false);
  useEffect(() => setShow(isAppleTouch() && !isStandalone()), []);
  if (!show) return null;
  return (
    <ol className="list-decimal ps-5 mt-4 text-sm text-soft leading-relaxed">
      <li>Yedek al ve “Dosyalara Kaydet”i seç.</li>
      <li>Safari&apos;de Paylaş düğmesine, sonra “Ana Ekrana Ekle”ye dokun.</li>
      <li>Ana ekrandaki uygulamayı aç, bu sayfadan “Yedeği yükle”ye dokun.</li>
    </ol>
  );
}

function About() {
  return (
    <section className="card p-4 sm:p-6 text-sm">
      <h2 className="text-2xl font-bold mb-2">Kaynaklar</h2>
      <ul className="grid gap-1.5 text-muted leading-relaxed">
        <li>Kur&apos;an metni: <a className="underline" href="https://tanzil.net" target="_blank" rel="noopener noreferrer">Tanzil</a> (Uthmani ve sade yazım). Metin değiştirilmemiştir.</li>
        <li>Kök, tür ve çekim çözümlemesi, kelime sıklıkları: <a className="underline" href="https://corpus.quran.com" target="_blank" rel="noopener noreferrer">Quranic Arabic Corpus</a> (Kais Dukes).</li>
        <li>Kelime kelime kayıtlar, kelime zamanlamaları ve Türkçe kelime anlamları: <a className="underline" href="https://quran.com" target="_blank" rel="noopener noreferrer">Quran.com</a>.</li>
        <li>Ayet kayıtları: <a className="underline" href="https://islamic.network" target="_blank" rel="noopener noreferrer">Islamic Network</a>. Meal: Diyanet İşleri, <a className="underline" href="https://alquran.cloud" target="_blank" rel="noopener noreferrer">Al Quran Cloud</a> üzerinden.</li>
        <li>Okuma denetimi: <a className="underline" href="https://tilawa.dev" target="_blank" rel="noopener noreferrer">Tilawa</a>.</li>
      </ul>
      <details className="mt-3">
        <summary className="text-leaf font-medium min-h-9 flex items-center gap-1.5">Sürüm {APP_VERSION} · {BUILD_DATE} <span className="chevron"><Icon name="asagi" /></span></summary>
        <ul className="grid gap-2.5 mt-1">{CHANGELOG.map(c => <li key={c.version}><b>{c.version}</b> <span className="text-muted">{c.date}</span><p className="text-soft leading-relaxed">{c.note}</p></li>)}</ul>
      </details>
    </section>
  );
}
