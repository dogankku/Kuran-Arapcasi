// Kur'an Oku ekranı için öğrenilen kelimelerin numaraları. Bütün kelime verisini yüklemeden, doğrudan kayıttan okunur.
const STORAGE_KEY = "ayet-hafizasi-clean-v1"; // lib/learning.ts ile aynı

export type CardStatus = "yeni" | "ogreniliyor" | "ogrenildi";
export function readStatuses(): Map<number, CardStatus> {
  const out = new Map<number, CardStatus>();
  try {
    const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "{}") as Record<string, { known?: boolean; lastStudiedAt?: string | null }>;
    for (const [id, p] of Object.entries(raw)) if (p?.lastStudiedAt) out.set(Number(id), p.known ? "ogrenildi" : "ogreniliyor");
  } catch { /* kayıt yok ya da kapalı */ }
  return out;
}
