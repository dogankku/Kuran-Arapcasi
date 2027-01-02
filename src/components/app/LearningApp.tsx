"use client";
import { useLayoutEffect, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import { dueWords, wordById } from "@/lib/learning";
import { useLearner } from "@/components/app/useLearner";
import { useRoute, type SectionId } from "@/components/app/route";
import { Sheet, SheetClose } from "@/components/ui";
import { AnchorProvider } from "@/components/learn/MemoryCard";
import { WordDetail } from "@/components/learn/WordDetail";
import { SearchSheet } from "@/components/app/SearchSheet";
import { TodaySection } from "@/components/app/TodaySection";
import { WordsSection } from "@/components/app/WordsSection";
import { GrammarSection } from "@/components/app/GrammarSection";
import { QuranSection } from "@/components/app/QuranSection";
import { ProgressSection } from "@/components/app/ProgressSection";
import { ViewSheet } from "@/components/app/ViewSettings";
import { BASE_PATH } from "@/lib/asset";
import { CLOUD_ENABLED } from "@/lib/cloud";
import Icon, { Logo, type IconName } from "@/components/Icon";

// Hesap ve bulut eşitlemesi yalnız anahtar tanımlıysa indirilir
const CloudSync = CLOUD_ENABLED ? dynamic(() => import("@/components/cloud/CloudSync"), { ssr: false }) : null;

const NAV: { id: SectionId; label: string; icon: IconName }[] = [
  { id: "bugun", label: "Bugün", icon: "mihrap" },
  { id: "kelimeler", label: "Kelimeler", icon: "liste" },
  { id: "gramer", label: "Gramer", icon: "kalem" },
  { id: "kuran", label: "Kur'an", icon: "kitap" },
  { id: "ilerleme", label: "İlerleme", icon: "yildiz8" },
];

export default function LearningApp() {
  const learner = useLearner();
  const route = useRoute();
  const [searching, setSearching] = useState(false);
  const [viewing, setViewing] = useState(false);
  const [openId, setOpenId] = useState<number | null>(null);
  const word = openId === null ? undefined : wordById.get(openId);
  // Başka sayfaya geçince (ör. geri tuşu) açık pencere kapanır. Sözlük adresiyle açılan kelime bundan sonra açıldığı için etkilenmez.
  useLayoutEffect(() => { setOpenId(null); setSearching(false); setViewing(false); }, [route.section, route.tab]);
  const store = useMemo(() => ({ own: learner.anchors, save: learner.setAnchor }), [learner.anchors, learner.setAnchor]);
  const due = useMemo(() => (learner.ready ? dueWords(learner.progress, learner.today).length : 0), [learner.ready, learner.progress, learner.today]);

  return (
    <AnchorProvider value={store}>
    <div className="app-body max-w-5xl mx-auto px-3 sm:px-5 relative">
      <div aria-hidden className="mushaf-pattern pointer-events-none absolute inset-x-0 top-0 h-56" />

      <header className="app-header relative flex items-center gap-2 py-3">
        <a href="#bugun" className="flex items-center gap-2.5 me-auto no-underline text-leaf min-w-0">
          <Logo size={38} className="shrink-0" />
          <span className="brand-name font-display font-bold text-xl leading-tight truncate max-[339px]:sr-only">Ayet Hafızası</span>
        </a>
        <button type="button" onClick={() => setViewing(true)} className="chip !px-3 min-h-11" aria-label="Yazı boyu, gece görünümü ve ses"><span aria-hidden className="font-display font-bold text-lg leading-none">Aa</span></button>
        <button type="button" onClick={() => setSearching(true)} className="chip !px-3 min-h-11" aria-label="Kelime ara"><Icon name="ara" className="text-lg" /></button>
        <a href={`${BASE_PATH}/hatim/`} aria-label="Kur'an Oku" className="btn btn-primary !px-3.5 whitespace-nowrap"><Icon name="kitap" className="max-sm:hidden" /><span><span className="max-sm:hidden">Kur&apos;an </span>Oku</span></a>
      </header>

      <nav aria-label="Bölümler" className="app-nav">
        {NAV.map(item => (
          <a key={item.id} href={`#${item.id}`} aria-current={route.section === item.id ? "page" : undefined}>
            <span className="pill">
              <Icon name={item.icon} />
              {item.id === "kelimeler" && due > 0 && <span className="nav-badge" aria-label={`${due} kelime tekrar bekliyor`}>{due > 99 ? "99+" : due}</span>}
            </span>
            {item.label}
          </a>
        ))}
      </nav>

      <main className="relative">
        <h1 className="sr-only">{NAV.find(item => item.id === route.section)?.label} · Ayet Hafızası</h1>
        {learner.saveFailed && (
          <p role="alert" className="rounded-xl px-4 py-3 mb-4 text-sm bg-blush text-brick-dark">
            İlerlemen bu cihaza kaydedilemiyor: tarayıcının depolaması kapalı ya da dolu. Gizli sekmedeysen normal sekmede aç.
          </p>
        )}
        {!learner.ready ? <div className="card h-72 animate-pulse" aria-busy="true" aria-label="Yükleniyor" /> : (
          <>
            {route.section === "bugun" && <TodaySection learner={learner} route={route} />}
            {route.section === "kelimeler" && <WordsSection learner={learner} route={route} openWord={setOpenId} />}
            {route.section === "gramer" && <GrammarSection learner={learner} route={route} />}
            {route.section === "kuran" && <QuranSection learner={learner} route={route} />}
            {route.section === "ilerleme" && <ProgressSection learner={learner} route={route} />}
          </>
        )}
      </main>

      {CloudSync && learner.ready && <CloudSync learner={learner} />}

      <SearchSheet open={searching} onClose={() => setSearching(false)} progress={learner.progress}
        onPick={id => { setSearching(false); setOpenId(id); }} />
      <ViewSheet open={viewing} onClose={() => setViewing(false)} />
      <Sheet open={!!word} onClose={() => setOpenId(null)} label={word ? `${word.turkish_meaning} kelimesi` : "Kelime"}>
        {word && (
          <div className="p-4 sm:p-5">
            <div className="flex justify-end mb-2"><SheetClose onClose={() => setOpenId(null)} /></div>
            <WordDetail word={word} progress={learner.progress[word.id] ?? null} onOpen={setOpenId} />
          </div>
        )}
      </Sheet>
    </div>
    </AnchorProvider>
  );
}
