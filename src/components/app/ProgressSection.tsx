"use client";
// İlerleme: hocanın değerlendirmesi, kelime ilerlemesi ve ayarlar.
import { useEffect, useMemo, useRef, useState } from "react";
import { coverageOf, knownIds, levelProgress, percent, reviewForecast, studiedIds } from "@/lib/learning";
import { backupFile, lastBackupAt, markBackup, readBackup } from "@/lib/storage";
import { SKILL_INFO, anchorRates, type SkillState } from "@/lib/habits";
import { groupTitle } from "@/lib/anchors";
import { studiedMistakes } from "@/lib/drills";
import { decisionsOf, habitFacts, reportText, verdictOf } from "@/lib/coach";
import { planBudget, type PlanItem } from "@/lib/plan";
import { addDays, dayOf } from "@/lib/day";
import { RANKS, getNextRank, getRank } from "@/data/ranks";
import { APP_VERSION, BUILD_DATE, CHANGELOG } from "@/data/version";
import type { Learner } from "@/components/app/useLearner";
import type { Route } from "@/components/app/route";
import { Tabs } from "@/components/app/Tabs";
import { Forecast } from "@/components/app/WordsSection";
import { GoalChoice, TimeChoice } from "@/components/app/StudySettings";
import { ViewSettings } from "@/components/app/ViewSettings";
import { isAppleTouch, isStandalone } from "@/components/app/InstallTip";
import { Coach } from "@/components/learn/Lessons";
import { Session } from "@/components/learn/Session";
import { Ar, Bar, Rich, Ring } from "@/components/ui";
import Icon from "@/components/Icon";

export function ProgressSection({ learner, route }: { learner: Learner; route: Route }) {
  const tab = ["kelimeler", "ayarlar"].includes(route.tab) ? route.tab : "hoca";
  return (
    <>
      <Tabs base="ilerleme" active={tab} label="İlerleme bölümleri" items={[{ id: "hoca", label: "Değerlendirme" }, { id: "kelimeler", label: "Kelimelerim" }, { id: "ayarlar", label: "Ayarlar" }]} />
      <div className="max-w-3xl mx-auto">
        {tab === "hoca" && <Report learner={learner} />}
        {tab === "kelimeler" && <Words learner={learner} />}
        {tab === "ayarlar" && <Settings learner={learner} />}
      </div>
    </>
  );
}

// ─── Hocanın değerlendirmesi ────────────────────────────────────────────────

const LEVEL: Record<SkillState["level"], { label: string; tag: string }> = {
  yeni: { label: "henüz az cevap", tag: "tag" },
  zayif: { label: "zorlanıyorsun", tag: "tag tag-brick" },
  gelisiyor: { label: "gelişiyor", tag: "tag tag-gold" },
  guclu: { label: "sağlam", tag: "tag tag-leaf" },
};

function Report({ learner }: { learner: Learner }) {
  const { tutor, progress, habits, profile, name } = learner;
  const [drill, setDrill] = useState<PlanItem[] | null>(null);
  const input = { name, state: tutor, progress, habits, profile };
  const mistakes = useMemo(() => studiedMistakes(tutor), [tutor]);
  if (drill) return <Session items={drill} learner={learner} onExit={() => { setDrill(null); window.scrollTo({ top: 0 }); }} />;
  const practise = (keys: string[]) => { setDrill([{ type: "mistakes", keys, minutes: 2 }]); window.scrollTo({ top: 0 }); };
  const skills = profile.skills.filter(s => s.count > 0);
  return (
    <div className="grid gap-4">
      <section className="card p-4 sm:p-6">
        <Coach><Rich text={verdictOf(input)} /></Coach>
        <ul className="grid gap-3.5 mt-5">
          {(skills.length ? skills : profile.skills.slice(0, 3)).map(s => (
            <li key={s.skill}>
              <div className="flex items-center justify-between gap-2 mb-1">
                <span className="font-semibold">{SKILL_INFO[s.skill].title}</span>
                <span className={LEVEL[s.level].tag}>
                  {s.level === "yeni" ? LEVEL.yeni.label : `%${Math.round(s.accuracy * 100)} · ${LEVEL[s.level].label}`}
                  {s.trend !== 0 && <span title={s.trend > 0 ? "Yükseliyor" : "Düşüyor"}>{s.trend > 0 ? "↑" : "↓"}</span>}
                </span>
              </div>
              <Bar value={s.level === "yeni" ? 0 : s.accuracy * 100} tone={s.level === "guclu" ? undefined : "gold"} label={SKILL_INFO[s.skill].title} />
              <div className="text-muted text-sm mt-1">{SKILL_INFO[s.skill].text}</div>
            </li>
          ))}
        </ul>
        {profile.ready && <ShareReport text={() => reportText(input)} />}
      </section>

      <section className="card p-4 sm:p-6">
        <h2 className="text-2xl font-bold mb-1">Programını sana göre ayarladım</h2>
        <ul>
          {decisionsOf(input).map(d => (
            <li key={d.title} className="py-2.5 border-b border-line/60 last:border-0"><span className="block font-semibold"><Rich text={d.title} /></span><span className="block text-muted leading-snug"><Rich text={d.text} /></span></li>
          ))}
        </ul>
      </section>

      <Anchors learner={learner} />

      <section className="card p-4 sm:p-6">
        <h2 className="text-2xl font-bold mb-3">Çalışma düzenin</h2>
        <Rhythm learner={learner} />
        <dl className="grid grid-cols-2 gap-x-4 gap-y-2.5 mt-4">
          {habitFacts(input).map(f => <div key={f.label}><dt className="text-muted text-sm">{f.label}</dt><dd className="m-0 font-semibold">{f.value}</dd></div>)}
        </dl>
        <Reminder learner={learner} />
      </section>

      {mistakes.length > 0 && (
        <section className="card p-4 sm:p-6">
          <h2 className="text-2xl font-bold">Zorlandıkların</h2>
          <p className="text-muted mb-3">Doğru yaptıkça listeden düşer. Birine dokunursan yalnız onu çalışırız.</p>
          <div className="flex flex-wrap gap-2">
            {mistakes.slice(0, 12).map(m => (
              <button key={m.key} type="button" className="chip !whitespace-normal text-start" onClick={() => practise([m.key])}>
                <span><Rich text={m.label} /></span>{m.count > 1 && <span className="text-brick-dark">×{m.count}</span>}
              </button>
            ))}
          </div>
          <button type="button" className="btn btn-outline w-full mt-4" onClick={() => practise(mistakes.slice(0, 6).map(m => m.key))}>{mistakes.length > 6 ? "İlk altısını çalış" : "Hepsini çalış"}</button>
        </section>
      )}
    </div>
  );
}

/** Hangi tür hafıza çapası bu öğrencide tutuyor? Tekrar günü gelen kelimelerin cevaplarından ölçülür. */
function Anchors({ learner }: { learner: Learner }) {
  const rates = anchorRates(learner.habits);
  const own = Object.keys(learner.anchors).length;
  return (
    <section className="card p-4 sm:p-6">
      <h2 className="text-2xl font-bold">Hafıza çapaların</h2>
      {rates.length > 0 ? (
        <>
          <p className="text-muted mb-3">Tekrar günü gelen kelimeleri hangi çapayla daha iyi hatırlıyorsun?</p>
          <ul className="grid gap-3">
            {rates.map(x => (
              <li key={x.group}>
                <div className="flex items-center justify-between gap-2 mb-1"><span className="font-semibold">{groupTitle(x.group)}</span><span className="text-muted text-sm tabular-nums">%{Math.round(x.rate * 100)}</span></div>
                <Bar value={x.rate * 100} tone={x.rate < 0.75 ? "gold" : undefined} label={groupTitle(x.group)} />
              </li>
            ))}
          </ul>
        </>
      ) : <p className="text-muted leading-relaxed mt-1">Her kelimenin bir çapası var: Türkçedeki akrabası, ses benzerliği ya da bildiğin bir dua. Tekrarlarda sende hangisinin tuttuğunu izleyip burada göstereceğim.</p>}
      <a href={own ? "#kelimeler/kartlar/benim" : "#kelimeler/kartlar"} className="btn btn-soft w-full mt-4">{own ? `Kendi yazdığın ${own} çapa` : "Hafıza kartlarını aç"}</a>
    </section>
  );
}

function ShareReport({ text }: { text: () => string }) {
  const [state, setState] = useState("");
  const share = async () => {
    try {
      if (navigator.share) { await navigator.share({ title: "Kur'an Arapçası değerlendirmesi", text: text() }); return; }
      await navigator.clipboard.writeText(text());
      setState("Kopyalandı; istediğin yere yapıştırabilirsin.");
    } catch (error) { if ((error as Error).name !== "AbortError") setState("Paylaşılamadı; ekran görüntüsü alabilirsin."); }
  };
  return (
    <div className="mt-5">
      <button type="button" onClick={share} className="btn btn-outline w-full">Değerlendirmeyi paylaş</button>
      <p role="status" className="text-sm text-muted text-center mt-1.5">{state || "Bir hocan varsa ona göstermek için: nerede zorlandığın bir bakışta görünür."}</p>
    </div>
  );
}

/** Son 14 gün: çubuğun boyu o günkü cevap sayısıdır */
function Rhythm({ learner }: { learner: Learner }) {
  const today = learner.today || dayOf();
  const days = Array.from({ length: 14 }, (_, i) => addDays(today, i - 13)).map(day => ({ day, count: learner.habits.days[day]?.[0] ?? 0 }));
  const max = Math.max(20, ...days.map(d => d.count));
  const label = (day: string) => new Date(`${day}T12:00`).toLocaleDateString("tr-TR", { weekday: "narrow" });
  return (
    <ol className="grid gap-1 items-end" style={{ gridTemplateColumns: "repeat(14, minmax(0, 1fr))" }} aria-label="Son 14 günde verilen cevap sayıları">
      {days.map(d => (
        <li key={d.day} className="text-center" title={`${d.day}: ${d.count} cevap`}>
          <div className="h-16 flex items-end"><div className={`w-full rounded-t ${d.count ? "bg-leaf" : "bg-track"}`} style={{ height: d.count ? `${Math.max(12, (d.count / max) * 100)}%` : "4px" }} /></div>
          <div className={`text-xs mt-1 ${d.day === today ? "text-leaf font-bold" : "text-muted"}`}>{label(d.day)}<span className="sr-only"> {d.count} cevap</span></div>
        </li>
      ))}
    </ol>
  );
}

/** Takvime her gün için hatırlatma ekler: site kapalıyken bildirim gönderemez, telefonun takvimi gönderir. */
function Reminder({ learner }: { learner: Learner }) {
  const [time, setTime] = useState(`${String(learner.profile.usualHour ?? 20).padStart(2, "0")}:00`);
  const [saved, setSaved] = useState(false);
  const minutes = planBudget(learner.tutor, learner.habits, learner.profile);
  const save = async () => {
    const [hour, minute] = time.split(":");
    const day = addDays(dayOf(), 1).replaceAll("-", "");
    const url = `${window.location.origin}${window.location.pathname}`;
    const body = [
      "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Ayet Hafizasi//TR", "CALSCALE:GREGORIAN", "BEGIN:VEVENT", `UID:ayet-hafizasi-${Date.now()}@ders`,
      `DTSTAMP:${new Date().toISOString().replace(/[-:]|\.\d+/g, "")}`, `DTSTART:${day}T${hour}${minute}00`, `DURATION:PT${minutes}M`, "RRULE:FREQ=DAILY",
      "SUMMARY:Kur'an Arapçası dersi", `DESCRIPTION:Bugünkü dersin hazır: ${url}`, `URL:${url}`,
      "BEGIN:VALARM", "ACTION:DISPLAY", "TRIGGER:PT0M", "DESCRIPTION:Kur'an Arapçası dersi", "END:VALARM", "END:VEVENT", "END:VCALENDAR", "",
    ].join("\r\n");
    const file = new File([body], "ders-hatirlatma.ics", { type: "text/calendar" });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(file); link.download = file.name; link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 10_000);
    setSaved(true);
  };
  return (
    <div className="card-soft p-4 mt-4">
      <h3 className="text-xl font-bold">Ders saatini hatırlat</h3>
      <p className="text-muted leading-snug mt-0.5 mb-3">{learner.profile.usualHour !== null ? "Genelde bu saatlerde çalışıyorsun. " : ""}Saati seç; telefonunun takvimine her gün tekrarlanan bir hatırlatma ekleyeyim.</p>
      <div className="flex gap-2">
        <input type="time" value={time} onChange={event => setTime(event.target.value || "20:00")} aria-label="Ders saati" className="min-h-12 rounded-xl border border-line bg-paper px-3 text-base" />
        <button type="button" onClick={save} className="btn btn-primary flex-1 !px-3 whitespace-nowrap">Takvime ekle</button>
      </div>
      {saved && <p role="status" className="text-sm text-leaf mt-2">“ders-hatirlatma.ics” indirildi. Dosyayı açıp takvimde “Ekle” demen yeterli.</p>}
    </div>
  );
}

// ─── Kelimelerim ────────────────────────────────────────────────────────────

function Words({ learner }: { learner: Learner }) {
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
          <span className="w-12 h-12 shrink-0 rounded-2xl bg-brand text-brand-ink text-2xl flex items-center justify-center"><Icon name={rank.icon} /></span>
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
    </div>
  );
}

// ─── Ayarlar ────────────────────────────────────────────────────────────────

function Settings({ learner }: { learner: Learner }) {
  return (
    <div className="grid gap-4">
      <section className="card p-4 sm:p-6">
        <h2 className="text-2xl font-bold mb-3">Görünüm ve ses</h2>
        <ViewSettings />
      </section>
      <section className="card p-4 sm:p-6">
        <h2 className="text-2xl font-bold mb-3">Hocan seni tanısın</h2>
        <label className="block mb-5">
          <span className="font-semibold">Adın</span>
          <input value={learner.name} onChange={event => learner.setName(event.target.value)} maxLength={40} placeholder="Hoca sana nasıl seslensin?" autoComplete="given-name"
            className="mt-1.5 w-full min-h-12 rounded-xl border border-line bg-cream px-4 text-base outline-none focus:border-leaf" />
        </label>
        <h3 className="text-xl font-bold mb-2">Amacın</h3>
        <GoalChoice learner={learner} />
        <h3 className="text-xl font-bold mt-5 mb-2">Günlük süre</h3>
        <TimeChoice learner={learner} />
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
        İlerlemen, yazdığın çapalar ve hocanın senin hakkındaki notları yalnız bu tarayıcıda durur. Telefonu değiştirmeden ya da tarayıcı verilerini silmeden önce yedek al. {last ? `Son yedek: ${new Date(last).toLocaleDateString("tr-TR")}.` : "Henüz yedek almadın."}
      </p>
      <div className="grid sm:grid-cols-2 gap-2">
        <button type="button" onClick={save} className="btn btn-primary"><Icon name="indir" /> Yedek al</button>
        <button type="button" onClick={() => input.current?.click()} className="btn btn-outline"><Icon name="yukle" /> Yedeği yükle</button>
        <input ref={input} type="file" accept=".json,application/json" className="sr-only" aria-label="Yedek dosyası" tabIndex={-1} onChange={event => load(event.target.files?.[0])} />
      </div>
      {message && <p role="status" className={`text-sm mt-3 ${message.ok ? "text-leaf" : "text-brick-dark"}`}>{message.text}</p>}
      <InstallHelp />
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
        <li>Resmi çizilmemiş hafıza kartlarındaki simgeler: <a className="underline" href="https://game-icons.net" target="_blank" rel="noopener noreferrer">game-icons.net</a> (Lorc, Delapouite ve katkıda bulunanlar, CC BY 3.0); renkleri değiştirildi.</li>
      </ul>
      <details className="mt-3">
        <summary className="text-leaf font-medium min-h-9 flex items-center gap-1.5">Sürüm {APP_VERSION} · {BUILD_DATE} <span className="chevron"><Icon name="asagi" /></span></summary>
        <ul className="grid gap-2.5 mt-1">{CHANGELOG.map(c => <li key={c.version}><b>{c.version}</b> <span className="text-muted">{c.date}</span><p className="text-soft leading-relaxed">{c.note}</p></li>)}</ul>
      </details>
    </section>
  );
}
