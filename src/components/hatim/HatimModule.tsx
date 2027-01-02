"use client";
import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { SURAH_LIST } from "@/data/surahList";
import {
  HATIM_RECITERS, estimateSegments, loadGloss, loadLemmas, loadMeal, loadRecitation, loadSurah, wordAt,
  type AyahAudio, type HatimReciter, type Segment, type Verse,
} from "@/lib/quranData";
import { readStatuses } from "@/lib/knownWords";
import { readPlace, savePlace } from "@/lib/quranPlace";
import { stopAudio } from "@/lib/audio";
import { BASE_PATH } from "@/lib/asset";
import { useRecitation, RecitePanel } from "@/components/hatim/ReciteMode";
import { SurahPicker } from "@/components/hatim/SurahPicker";
import { WordPanel } from "@/components/hatim/WordPanel";
import { Bar, Sheet, SheetClose } from "@/components/ui";
import Icon from "@/components/Icon";

// ─── Ayarlar ────────────────────────────────────────────────────────────────
type Settings = { reciter: string; meal: boolean; gloss: boolean; marks: boolean; size: 0 | 1 | 2; repeat: 1 | 3 | 5 | 0; speed: number; follow: boolean };
const DEFAULTS: Settings = { reciter: "alafasy", meal: true, gloss: false, marks: true, size: 1, repeat: 1, speed: 1, follow: true };
const SETTINGS_KEY = "ayet-okuma-ayar";
const SIZES = ["1.6rem", "1.95rem", "2.5rem"];
const SPEEDS = [0.5, 0.75, 1, 1.25, 1.5];
// iOS, sesi yalnız dokunuş anında başlatmaya izin verir: kayıt adresi beklenirken öğe bu boş kayıtla açılır
const SILENCE = "data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAESsAACJWAAACABAAZGF0YQAAAAA=";

function parseHash(hash: string): { surah: number; ayah: number } | null {
  const match = /^#(\d{1,3})(?::(\d{1,3}))?$/.exec(hash);
  const meta = match && SURAH_LIST[Number(match[1]) - 1];
  return meta ? { surah: meta.n, ayah: Math.min(meta.vc, Math.max(1, Number(match[2] ?? 1))) } : null;
}

// ─── Ayet ───────────────────────────────────────────────────────────────────
/** Türkçesi verilmeyen kelime, anlamı birlikte yazılan önceki kelimeyle aynı kutuda gösterilir. */
function groupWords(count: number, gloss: string[] | undefined): number[][] {
  const groups: number[][] = [];
  for (let i = 0; i < count; i++) {
    if (gloss && i > 0 && !gloss[i]) groups[groups.length - 1].push(i);
    else groups.push([i]);
  }
  return groups;
}

const VerseRow = memo(function VerseRow({ verse, active, playing, meal, gloss, known, size, picked, onPlay, onWord }: {
  verse: Verse; active: boolean; playing: boolean; meal?: string; gloss?: string[]; known: ReadonlySet<number>; size: string; picked: number | null;
  onPlay: (ayah: number) => void; onWord: (ayah: number, index: number) => void;
}) {
  const groups = groupWords(verse.words.length, gloss);
  return (
    <li data-ayah={verse.n} className={`scroll-mt-2 rounded-2xl border px-3 sm:px-5 py-2 mb-3 ${active ? "bg-paper border-gold shadow-sm" : "bg-paper/70 border-line"}`}
      style={{ contentVisibility: "auto", containIntrinsicSize: "auto 9rem" }}>
      <div dir="rtl" lang="ar" className="flex flex-wrap items-start" style={{ fontSize: size }}>
        {groups.map(group => (
          <span key={group[0]} className="inline-flex flex-col items-center">
            <span className="inline-flex">
              {group.map(i => (
                <button key={i} type="button" data-word-key={`${verse.n}-${i}`} data-known={verse.words[i].lemmas.some(l => known.has(l)) ? "" : undefined}
                  aria-pressed={picked === i} onClick={() => onWord(verse.n, i)} className={`q-word ${picked === i ? "!bg-honey" : ""}`}>
                  <span className="q-text ar-mushaf">{verse.words[i].text}</span>
                </button>
              ))}
            </span>
            {gloss && <span className="q-gloss pb-1.5">{gloss[group[0]]}</span>}
          </span>
        ))}
        <button type="button" onClick={() => onPlay(verse.n)} aria-label={playing ? "Durdur" : `${verse.n}. ayeti dinle`} title={playing ? "Durdur" : "Ayeti dinle"}
          className={`self-center w-10 h-10 mx-1.5 rounded-full border text-sm font-semibold flex items-center justify-center ${playing ? "bg-leaf text-paper border-leaf" : "border-gold text-bronze"}`}
          style={{ fontFamily: "var(--font-sans)" }}>
          {playing ? <Icon name="duraklat" /> : verse.n}
        </button>
      </div>
      {meal && <p className="text-soft leading-relaxed mt-1 mb-1">{meal}</p>}
    </li>
  );
});

// ─── Ekran ──────────────────────────────────────────────────────────────────
export default function HatimModule() {
  const [surah, setSurah] = useState(0);
  const [verses, setVerses] = useState<Verse[]>([]);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [current, setCurrent] = useState(1);
  const [playing, setPlaying] = useState(false);
  const [notice, setNotice] = useState("");
  const [settings, setSettings] = useState<Settings>(DEFAULTS);
  const [meal, setMeal] = useState<string[] | null>(null);
  const [mealFailed, setMealFailed] = useState(false);
  const [gloss, setGloss] = useState<ReadonlyMap<number, string[]>>(new Map());
  const [lemmaCards, setLemmaCards] = useState<number[] | null>(null);
  const [picked, setPicked] = useState<{ ayah: number; index: number } | null>(null);
  const [picking, setPicking] = useState(false);
  const [adjusting, setAdjusting] = useState(false);
  const [reciting, setReciting] = useState(false);

  const scroller = useRef<HTMLElement>(null);
  const audio = useRef<HTMLAudioElement | null>(null);
  const tracks = useRef<AyahAudio[] | null>(null);
  const segments = useRef<Segment[]>([]);
  const marked = useRef<HTMLElement | null>(null);
  const frame = useRef(0);
  const repeats = useRef(0);
  const goTo = useRef<number | null>(null);
  const live = useRef({ settings, verses, surah, current });
  live.current = { settings, verses, surah, current };

  const meta = SURAH_LIST[surah - 1];
  const reciter: HatimReciter = HATIM_RECITERS.find(r => r.id === settings.reciter) ?? HATIM_RECITERS[0];
  const change = useCallback((next: Partial<Settings>) => setSettings(s => {
    const merged = { ...s, ...next };
    try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(merged)); } catch { /* kayıt kapalı */ }
    return merged;
  }), []);

  // Ekran dışındaki ayetlerin yüksekliği tahminidir ve meal sonradan gelir; kullanıcı kaydırana dek hedef ayete yeniden hizalanır
  const anchor = useRef<number | null>(null);
  const align = useCallback(() => {
    let tries = 6;
    const step = () => {
      const ayah = anchor.current;
      const row = ayah === null ? null : scroller.current?.querySelector(`[data-ayah="${ayah}"]`);
      if (!row) return;
      row.scrollIntoView({ block: "start" });
      if (--tries > 0) setTimeout(step, 90);
    };
    requestAnimationFrame(step);
  }, []);
  const scrollToAyah = useCallback((ayah: number) => {
    if (ayah <= 1) { anchor.current = null; scroller.current?.scrollTo({ top: 0 }); return; }
    anchor.current = ayah;
    align();
  }, [align]);
  useEffect(() => {
    const box = scroller.current;
    const release = () => { anchor.current = null; };
    const events = ["wheel", "touchstart", "pointerdown", "keydown"] as const;
    events.forEach(name => box?.addEventListener(name, release, { passive: true }));
    return () => events.forEach(name => box?.removeEventListener(name, release));
  }, []);
  useEffect(() => { if (anchor.current !== null) align(); }, [meal, gloss, align]);


  // ── Açılış: adresteki ya da kayıtlı yer ─────────────────────────────────
  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(SETTINGS_KEY) ?? "null");
      if (saved && typeof saved === "object") setSettings({ ...DEFAULTS, ...saved });
    } catch { /* bozuk kayıt: varsayılanlar */ }
    const open = () => {
      const target = parseHash(window.location.hash) ?? (live.current.surah ? null : readPlace() ?? { surah: 1, ayah: 1 });
      if (window.location.hash === "#sec") setPicking(true);
      if (!target) return;
      goTo.current = target.ayah;
      setSurah(target.surah);
      setCurrent(target.ayah);
      if (live.current.surah === target.surah) scrollToAyah(target.ayah);
    };
    open();
    window.addEventListener("hashchange", open);
    return () => window.removeEventListener("hashchange", open);
  }, [scrollToAyah]);

  // ── Sure metni ve meal ──────────────────────────────────────────────────
  useEffect(() => {
    if (!surah) return;
    let alive = true;
    setVerses([]); setFailed(false); setMeal(null); setMealFailed(false); setGloss(new Map()); setPicked(null); setNotice("");
    loadSurah(surah).then(list => { if (alive) setVerses(list); }, () => { if (alive) setFailed(true); });
    loadMeal(surah).then(list => { if (alive) setMeal(list); }, () => { if (alive) setMealFailed(true); });
    return () => { alive = false; };
  }, [surah, attempt]);

  useEffect(() => {
    if (!verses.length) return;
    const ayah = goTo.current ?? 1;
    goTo.current = null;
    scrollToAyah(ayah);
  }, [verses, scrollToAyah]);

  // Kelime altı anlamlar istenirse bütün sure için sayfa sayfa gelir
  useEffect(() => {
    if (!settings.gloss || !verses.length) return;
    let alive = true;
    (async () => {
      for (let first = 1; first <= verses.length; first += 50) {
        const entries: [number, string[]][] = [];
        for (const v of verses.slice(first - 1, first + 49)) {
          const list = await loadGloss(surah, v.n).catch(() => null);
          if (list) entries.push([v.n, list]);
        }
        if (!alive) return;
        setGloss(old => new Map([...old, ...entries]));
      }
    })();
    return () => { alive = false; };
  }, [settings.gloss, verses, surah]);

  // Öğrenilen kelimelerin sözlük maddeleri
  useEffect(() => { loadLemmas().then(table => setLemmaCards(table.map(l => l[4])), () => setLemmaCards([])); }, []);
  const known = useMemo(() => {
    const statuses = readStatuses();
    const set = new Set<number>();
    lemmaCards?.forEach((id, i) => { if (id && statuses.get(id) === "ogrenildi") set.add(i); });
    return set;
  }, [lemmaCards]);
  const share = useMemo(() => {
    const all = verses.flatMap(v => v.words);
    return all.length && known.size ? all.filter(w => w.lemmas.some(l => known.has(l))).length / all.length : 0;
  }, [verses, known]);
  const noMarks = useMemo(() => new Set<number>(), []);

  // ── Kalınan yer ─────────────────────────────────────────────────────────
  useEffect(() => { if (surah && verses.length) savePlace(surah, current); }, [surah, current, verses]);
  useEffect(() => {
    const box = scroller.current;
    if (!box) return;
    let timer: ReturnType<typeof setTimeout>;
    const settle = () => {
      const top = box.getBoundingClientRect().top + 8;
      const row = [...box.querySelectorAll<HTMLElement>("[data-ayah]")].find(el => el.getBoundingClientRect().bottom > top + 40);
      if (row && audio.current?.paused !== false) savePlace(live.current.surah, Number(row.dataset.ayah));
    };
    const onScroll = () => { clearTimeout(timer); timer = setTimeout(settle, 700); };
    box.addEventListener("scroll", onScroll, { passive: true });
    return () => { clearTimeout(timer); box.removeEventListener("scroll", onScroll); };
  }, []);

  // ── Ses ve kelime takibi ────────────────────────────────────────────────
  const mark = useCallback((key: string | null) => {
    if ((marked.current?.dataset.wordKey ?? null) === key) return;
    marked.current?.removeAttribute("data-playing");
    const next = key ? scroller.current?.querySelector<HTMLElement>(`[data-word-key="${key}"]`) ?? null : null;
    next?.setAttribute("data-playing", "");
    marked.current = next;
    const box = scroller.current;
    if (next && box) {
      const a = next.getBoundingClientRect(), b = box.getBoundingClientRect();
      if (a.top < b.top + 12 || a.bottom > b.bottom - 24) next.scrollIntoView({ block: "center", behavior: "smooth" });
    }
  }, []);

  const follow = useCallback(() => {
    const element = audio.current;
    if (!element || element.paused) return;
    const at = wordAt(segments.current, element.currentTime * 1000);
    mark(at >= 0 ? `${live.current.current}-${at}` : null);
    frame.current = requestAnimationFrame(follow);
  }, [mark]);

  const pause = useCallback(() => {
    cancelAnimationFrame(frame.current);
    audio.current?.pause();
    mark(null);
    setPlaying(false);
  }, [mark]);

  // Okuyucu ya da sure değişince kayıt adresleri ve zamanlamalar önceden alınır
  useEffect(() => {
    if (!verses.length) return;
    let alive = true;
    tracks.current = null;
    pause();
    if (audio.current) audio.current.removeAttribute("src");
    loadRecitation(reciter, surah, verses).then(list => { if (alive) tracks.current = list; }, () => { /* çalarken yeniden denenir */ });
    return () => { alive = false; };
  }, [reciter, surah, verses, pause]);

  const play = useCallback(async (ayah: number, again = false) => {
    stopAudio();
    const element = (audio.current ??= new Audio());
    cancelAnimationFrame(frame.current);
    mark(null);
    if (!again) repeats.current = 0;
    live.current.current = ayah;
    setCurrent(ayah);
    setNotice("");
    const { verses: list, surah: chapter, settings: now } = live.current;
    if (!tracks.current) {
      element.onended = null; // önceki ayetin "sıradakine geç" işi boş kayıtla tetiklenmesin
      element.onerror = null;
      element.src = SILENCE;
      element.play().catch(() => { /* dokunuş izni için */ });
      const chosen = HATIM_RECITERS.find(r => r.id === now.reciter) ?? HATIM_RECITERS[0];
      try { tracks.current = await loadRecitation(chosen, chapter, list); }
      catch { setNotice("Ses kaydına ulaşılamadı. İnternet bağlantını kontrol et."); setPlaying(false); return; }
    }
    const track = tracks.current[ayah - 1];
    if (!track) return;
    segments.current = track.segments;
    element.onloadedmetadata = () => {
      if (!segments.current.length && Number.isFinite(element.duration)) segments.current = estimateSegments(list[ayah - 1].words, element.duration * 1000);
      element.playbackRate = live.current.settings.speed;
    };
    element.onended = () => {
      repeats.current += 1;
      const { settings: s, verses: v } = live.current;
      if (s.repeat === 0 || repeats.current < s.repeat) { void play(ayah, true); return; }
      if (s.follow && ayah < v.length) void play(ayah + 1);
      else pause();
    };
    element.onerror = () => { if (element.src !== SILENCE) { setNotice("Ses kaydı açılamadı."); pause(); } };
    element.src = track.url;
    try {
      await element.play();
      setPlaying(true);
      frame.current = requestAnimationFrame(follow);
    } catch (error) {
      if ((error as Error).name !== "AbortError") { setPlaying(false); setNotice("Ses başlatılamadı; oynat düğmesine yeniden dokun."); }
    }
    if ("mediaSession" in navigator) {
      const info = SURAH_LIST[chapter - 1];
      navigator.mediaSession.metadata = new MediaMetadata({ title: `${info.tr}, ${ayah}. ayet`, artist: HATIM_RECITERS.find(r => r.id === now.reciter)?.name ?? "", album: "Ayet Hafızası" });
      navigator.mediaSession.setActionHandler("nexttrack", () => void play(Math.min(live.current.verses.length, live.current.current + 1)));
      navigator.mediaSession.setActionHandler("previoustrack", () => void play(Math.max(1, live.current.current - 1)));
    }
  }, [follow, mark, pause]);

  useEffect(() => { if (audio.current) audio.current.playbackRate = settings.speed; }, [settings.speed]);
  useEffect(() => () => { cancelAnimationFrame(frame.current); audio.current?.pause(); }, []);

  // ── Ben okuyayım ────────────────────────────────────────────────────────
  const rec = useRecitation({ surahNum: surah, verses, onVerseChange: setCurrent });
  const busy = rec.status === "listening" || rec.status === "loading" || rec.status === "stopping";
  const state = useRef({ reciting, busy, playing });
  state.current = { reciting, busy, playing };

  const onPlay = useCallback((ayah: number) => {
    const s = state.current;
    if (s.reciting) { if (!s.busy) setCurrent(ayah); return; } // okuma modunda ayet numarası başlangıcı seçer
    if (s.playing && live.current.current === ayah) pause();
    else void play(ayah);
  }, [pause, play]);
  const onWord = useCallback((ayah: number, index: number) => setPicked(p => (p?.ayah === ayah && p.index === index ? null : { ayah, index })), []);

  const openSurah = (n: number, ayah = 1) => {
    if (busy) return;
    pause(); setPicking(false); setCurrent(ayah);
    goTo.current = ayah;
    if (n === surah) scrollToAyah(ayah); else setSurah(n);
    window.history.replaceState(null, "", `#${n}:${ayah}`);
  };
  const resume = () => {
    const element = audio.current;
    if (playing) { pause(); return; }
    if (element?.src && element.src !== SILENCE && !element.ended && element.currentTime > 0 && tracks.current) {
      element.play().then(() => { setPlaying(true); frame.current = requestAnimationFrame(follow); }, () => void play(current));
    } else void play(current);
  };
  const pickedWord = picked && verses[picked.ayah - 1]?.words[picked.index];

  // Kelime bilgisi açılınca dokunulan kelime pencerenin altında kalmasın
  useEffect(() => {
    if (!picked) return;
    const frameId = requestAnimationFrame(() => {
      const box = scroller.current?.getBoundingClientRect();
      const word = scroller.current?.querySelector(`[data-word-key="${picked.ayah}-${picked.index}"]`);
      const spot = word?.getBoundingClientRect();
      if (box && spot && (spot.bottom > box.bottom - 8 || spot.top < box.top + 8)) word?.scrollIntoView({ block: "center", behavior: "smooth" });
    });
    return () => cancelAnimationFrame(frameId);
  }, [picked]);

  return (
    <div className="fixed inset-x-0 top-0 h-[100dvh] flex bg-page" style={{ paddingTop: "var(--safe-top)" }}>
      <aside className="hidden md:block w-72 shrink-0 border-e border-line bg-cream"><SurahPicker selected={surah} onSelect={n => openSurah(n)} /></aside>

      <div className="flex-1 min-w-0 flex flex-col">
        <header className="shrink-0 flex items-center gap-2 px-3 py-2 border-b border-line bg-cream">
          <a href={`${BASE_PATH}/dashboard/`} className="chip !px-3" aria-label="Derslere dön"><Icon name="geri" /></a>
          <button type="button" onClick={() => setPicking(true)} className="flex-1 min-w-0 text-center md:pointer-events-none">
            <span className="block font-display font-bold text-xl leading-tight truncate">{meta?.tr ?? "Kur'an Oku"} <span className="md:hidden text-base text-muted"><Icon name="asagi" /></span></span>
            <span className="block text-muted text-xs truncate">{meta && `${meta.meaning} · ${meta.vc} ayet${share > 0 ? ` · tanıdık kelime %${Math.round(share * 100)}` : ""}`}</span>
          </button>
          <button type="button" onClick={() => setAdjusting(true)} className="chip !px-3" aria-label="Görünüm ve ses ayarları"><span className="font-display font-bold text-lg">Aa</span></button>
        </header>

        <main ref={scroller} className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-3 sm:px-6 py-4">
          <div className="max-w-3xl mx-auto">
            {failed ? (
              <div className="card p-6 text-center"><p className="mb-3">Sure açılamadı.</p><button type="button" onClick={() => setAttempt(n => n + 1)} className="btn btn-primary">Yeniden dene</button></div>
            ) : !verses.length ? <div className="card h-64 animate-pulse" aria-busy="true" aria-label="Yükleniyor" /> : (
              <>
                {surah !== 1 && surah !== 9 && <p lang="ar" className="ar-mushaf text-center text-3xl text-leaf mb-4">بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ</p>}
                {settings.meal && mealFailed && <p className="text-muted text-sm text-center mb-3">Meal şu an yüklenemedi; metin ve kelimeler çalışmaya devam eder.</p>}
                <ol>
                  {verses.map(v => (
                    <VerseRow key={v.n} verse={v} active={current === v.n} playing={playing && current === v.n} meal={settings.meal ? meal?.[v.n - 1] : undefined}
                      gloss={settings.gloss ? gloss.get(v.n) : undefined} known={settings.marks ? known : noMarks} size={SIZES[settings.size]}
                      picked={picked?.ayah === v.n ? picked.index : null} onPlay={onPlay} onWord={onWord} />
                  ))}
                </ol>
                {surah < 114 && <button type="button" onClick={() => openSurah(surah + 1)} className="btn btn-soft btn-big w-full mb-4">Sonraki sure: {SURAH_LIST[surah].tr}</button>}
              </>
            )}
          </div>
        </main>

        {picked && pickedWord && <WordPanel surah={surah} ayah={picked.ayah} index={picked.index} word={pickedWord} onClose={() => setPicked(null)} />}

        <footer className="shrink-0 border-t border-line bg-cream px-3 pt-2" style={{ paddingBottom: "calc(.6rem + var(--safe-bottom))" }}>
          <div className="max-w-3xl mx-auto">
            {notice && <p role="alert" className="text-sm text-brick-dark text-center mb-2">{notice}</p>}
            <div role="group" aria-label="Okuma biçimi" className="grid grid-cols-2 gap-1 p-1 mb-2 rounded-xl bg-sand">
              <button type="button" aria-pressed={!reciting} disabled={busy} onClick={() => { rec.reset(); setReciting(false); }}
                className={`min-h-10 rounded-lg text-sm font-semibold ${!reciting ? "bg-paper text-leaf shadow-sm" : "text-muted"}`}><Icon name="ses" /> Hafızı dinle</button>
              <button type="button" aria-pressed={reciting} disabled={!verses.length} onClick={() => { pause(); setReciting(true); }}
                className={`min-h-10 rounded-lg text-sm font-semibold ${reciting ? "bg-paper text-leaf shadow-sm" : "text-muted"}`}><Icon name="mikrofon" /> Ben okuyayım</button>
            </div>
            {reciting ? (
              <RecitePanel rec={rec} currentVerse={current} onClose={() => setReciting(false)} onJump={n => { setCurrent(n); scrollToAyah(n); }} />
            ) : (
              <div className="flex items-center gap-2">
                <button type="button" onClick={() => change({ speed: SPEEDS[(SPEEDS.indexOf(settings.speed) + 1) % SPEEDS.length] })} className="chip !px-2.5 min-w-12 justify-center tabular-nums" aria-label={`Hız ${settings.speed}, değiştir`}>{String(settings.speed).replace(".", ",")}×</button>
                <div className="flex-1 flex items-center justify-center gap-1 min-[360px]:gap-2.5">
                  <button type="button" disabled={current <= 1} onClick={() => void play(current - 1)} className="btn btn-plain !p-0 w-11 text-xl" aria-label="Önceki ayet"><Icon name="geri" /></button>
                  <button type="button" disabled={!verses.length} onClick={resume} className="btn btn-primary !p-0 w-14 h-14 !rounded-full text-2xl" aria-label={playing ? "Durdur" : `${current}. ayetten oku`}><Icon name={playing ? "duraklat" : "play"} /></button>
                  <button type="button" disabled={current >= verses.length} onClick={() => void play(current + 1)} className="btn btn-plain !p-0 w-11 text-xl" aria-label="Sonraki ayet"><Icon name="ileri" /></button>
                </div>
                <label className="chip !px-2"><span className="sr-only">Ayete git</span>
                  <select value={current} onChange={event => openSurah(surah, Number(event.target.value))} className="bg-transparent outline-none text-base min-h-9 min-w-11">
                    {verses.map(v => <option key={v.n} value={v.n}>{v.n}</option>)}
                  </select>
                  <span className="text-muted max-[379px]:hidden">/{verses.length}</span>
                </label>
              </div>
            )}
            {!reciting && <div className="mt-2"><Bar value={verses.length ? (current / verses.length) * 100 : 0} tone="gold" label="Suredeki yer" /></div>}
          </div>
        </footer>
      </div>

      <Sheet open={picking} onClose={() => setPicking(false)} label="Sure seç">
        <div className="h-[80dvh] flex flex-col">
          <div className="flex items-center justify-between p-3 pb-0"><h2 className="text-2xl font-bold">Sure seç</h2><SheetClose onClose={() => setPicking(false)} /></div>
          <div className="flex-1 min-h-0"><SurahPicker selected={surah} onSelect={n => openSurah(n)} /></div>
        </div>
      </Sheet>
      <Sheet open={adjusting} onClose={() => setAdjusting(false)} label="Görünüm ve ses">
        <SettingsPanel settings={settings} change={change} onClose={() => setAdjusting(false)} hasMarks={known.size > 0} />
      </Sheet>
    </div>
  );
}

function SettingsPanel({ settings, change, onClose, hasMarks }: { settings: Settings; change: (next: Partial<Settings>) => void; onClose: () => void; hasMarks: boolean }) {
  const toggle = (key: "meal" | "gloss" | "marks" | "follow", title: string, text: string) => (
    <label className="flex items-center gap-3 py-2.5 border-b border-line/60 cursor-pointer">
      <span className="flex-1"><span className="block font-medium">{title}</span><span className="block text-muted text-sm">{text}</span></span>
      <input type="checkbox" checked={settings[key]} onChange={event => change({ [key]: event.target.checked })} className="w-6 h-6 accent-[#0E5E4A]" />
    </label>
  );
  const choice = <T extends string | number>(label: string, value: T, list: [T, string][], pick: (v: T) => void) => (
    <div className="py-2.5 border-b border-line/60">
      <div className="font-medium mb-1.5">{label}</div>
      <div className="flex flex-wrap gap-1.5" role="group" aria-label={label}>
        {list.map(([v, text]) => <button key={v} type="button" aria-pressed={value === v} onClick={() => pick(v)} className={`chip ${value === v ? "chip-on" : ""}`}>{text}</button>)}
      </div>
    </div>
  );
  return (
    <div className="p-4 sm:p-5">
      <div className="flex items-center justify-between mb-1"><h2 className="text-2xl font-bold">Görünüm ve ses</h2><SheetClose onClose={onClose} /></div>
      {toggle("meal", "Meal", "Diyanet İşleri meali, ayetin altında")}
      {toggle("gloss", "Kelime altı anlam", "Her kelimenin Türkçesi kendi altında")}
      {toggle("marks", "Öğrendiklerimi işaretle", hasMarks ? "Kartlarından öğrendiğin kelimelerin altı çizilir" : "Kelime kartlarını öğrendikçe burada altları çizilir")}
      {choice("Yazı boyu", settings.size, [[0, "Küçük"], [1, "Orta"], [2, "Büyük"]], size => change({ size }))}
      <div className="py-2.5 border-b border-line/60">
        <div className="font-medium mb-1.5">Okuyucu</div>
        <div className="grid gap-1.5" role="group" aria-label="Okuyucu">
          {HATIM_RECITERS.map(r => (
            <button key={r.id} type="button" aria-pressed={settings.reciter === r.id} onClick={() => change({ reciter: r.id })} className={`card-soft px-3.5 py-2 text-start ${settings.reciter === r.id ? "!border-leaf !bg-mint" : ""}`}>
              <span className="font-medium">{r.name}</span>{r.note && <span className="block text-muted text-sm">{r.note}</span>}
            </button>
          ))}
        </div>
      </div>
      {choice("Her ayeti tekrarla", settings.repeat, [[1, "Kapalı"], [3, "3 kez"], [5, "5 kez"], [0, "Ben durdurana dek"]], repeat => change({ repeat: repeat as Settings["repeat"] }))}
      {toggle("follow", "Sonraki ayete geç", "Ayet bitince okumaya devam eder")}
    </div>
  );
}
