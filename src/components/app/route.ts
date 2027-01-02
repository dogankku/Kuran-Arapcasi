"use client";
// Bölümler adres çubuğunda (#kelimeler/sozluk/12) durur: geri tuşu çalışır, bağlantı paylaşılabilir.
import { useEffect, useMemo, useSyncExternalStore } from "react";

export type SectionId = "bugun" | "kelimeler" | "gramer" | "kuran" | "ilerleme";
export type Route = { section: SectionId; tab: string; item: string };

const SECTIONS: SectionId[] = ["bugun", "kelimeler", "gramer", "kuran", "ilerleme"];
/** Eski sürümün bölüm adları: kayıtlı yer imleri boşa düşmesin */
const OLD: Record<string, string> = {
  hoca: "bugun", yol: "bugun", kelime: "kelimeler/dersler", kokler: "kelimeler/sozluk", gorseller: "kelimeler/sozluk", quiz: "kelimeler/test", tekrar: "kelimeler/tekrar",
  morfo: "gramer/kaliplar", ayet: "kuran/ayetler", sure: "kuran/sureler", rutbe: "ilerleme/kelimeler",
};

export function parseRoute(hash: string): Route {
  let path = "";
  try { path = decodeURIComponent(hash.replace(/^#/, "")); } catch { /* bozuk adres: ana bölüm */ }
  path = OLD[path] ?? path;
  const [section, tab = "", item = ""] = path.split("/");
  return SECTIONS.includes(section as SectionId) ? { section: section as SectionId, tab, item } : { section: "bugun", tab: "", item: "" };
}

const subscribe = (notify: () => void) => {
  window.addEventListener("hashchange", notify);
  return () => window.removeEventListener("hashchange", notify);
};

export function go(path: string): void { window.location.hash = path; }
/** Geçmişe yeni kayıt eklemeden adresi değiştirir: dersten çıkınca geri tuşu derse değil, önceki ekrana götürür. */
export function goBack(path: string): void { window.location.replace(`#${path}`); }

export function useRoute(): Route {
  const hash = useSyncExternalStore(subscribe, () => window.location.hash, () => "");
  const route = useMemo(() => parseRoute(hash), [hash]);
  const key = `${route.section}/${route.tab}/${route.item}`;
  // Bölüm değişince sayfa başına dönülür; eskiden içerik ekranın altında kalıyordu.
  useEffect(() => { window.scrollTo({ top: 0, behavior: "instant" }); }, [key]);
  return route;
}
