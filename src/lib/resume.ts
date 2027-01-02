// Yarım kalan ders: "Ara ver" denince ya da sayfa kapanınca aynı gün kaldığı bölümden sürer.
import type { PlanItem } from "@/lib/plan";
import { stepOf } from "@/lib/tutor";
import { dayOf } from "@/lib/day";

const KEY = "ayet-yarim-v1";

export type Totals = { correct: number; total: number; wrong: { key: string; label: string }[] };
export type Unfinished = {
  day: string;
  items: PlanItem[];
  /** Sıradaki bölüm */
  at: number;
  startedAt: number;
  /** Şimdiye kadar çalışılan süre, dakika */
  minutes: number;
  planned: number;
  base: number;
  totals: Totals;
};
type Stored = Omit<Unfinished, "items"> & { items: (Omit<PlanItem, "step"> & { step?: string })[] };

export function saveUnfinished(u: Unfinished): void {
  const stored = { ...u, items: u.items.map(item => (item.type === "step" ? { ...item, step: item.step.id } : item)) };
  try { localStorage.setItem(KEY, JSON.stringify(stored)); } catch { /* kayıt kapalı: ders yine sürer */ }
}
export function clearUnfinished(): void {
  try { localStorage.removeItem(KEY); } catch { /* kayıt kapalı */ }
}

/** Kayıtlı yarım ders. Günü geçmişse `stale` döner: çalışılan süre alışkanlık kaydına yazılıp silinir. */
export function readUnfinished(): { lesson: Unfinished; stale: boolean } | null {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? "null") as Stored | null;
    if (!raw || !Array.isArray(raw.items) || typeof raw.at !== "number" || typeof raw.startedAt !== "number") return null;
    const items = raw.items.map(item => {
      if (item.type !== "step") return item as PlanItem;
      const step = stepOf(item.step ?? "");
      return step ? { ...item, step } as PlanItem : null;
    });
    if (items.includes(null) || raw.at >= items.length) { clearUnfinished(); return null; }
    return { lesson: { ...raw, items: items as PlanItem[] }, stale: raw.day !== dayOf() };
  } catch { return null; }
}
