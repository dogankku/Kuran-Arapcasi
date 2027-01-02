// Kur'an Oku ekranında kalınan yer.
import { SURAH_LIST } from "@/data/surahList";
import { BASE_PATH } from "@/lib/asset";

const KEY = "ayet-okuma-v1";

export function savePlace(surah: number, ayah: number): void {
  try { localStorage.setItem(KEY, JSON.stringify({ surah, ayah })); } catch { /* kayıt kapalı */ }
}

export function readPlace(): { surah: number; ayah: number; name: string; href: string } | null {
  try {
    const { surah, ayah } = JSON.parse(localStorage.getItem(KEY) ?? "null") ?? {};
    const meta = SURAH_LIST[surah - 1];
    if (!meta || !(ayah >= 1 && ayah <= meta.vc)) return null;
    return { surah, ayah, name: meta.tr, href: `${BASE_PATH}/hatim/#${surah}:${ayah}` };
  } catch { return null; }
}
