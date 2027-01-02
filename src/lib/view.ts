// Görünüm: yazı boyu, gündüz/gece ve hafız sesinin hızı. Bu cihazda saklanır.
export const VIEW_KEY = "ayet-gorunum";

export type View = { size: "normal" | "buyuk" | "cokbuyuk"; theme: "gunduz" | "gece" | "cihaz"; slow: boolean };
export const DEFAULT_VIEW: View = { size: "normal", theme: "gunduz", slow: false };

/**
 * Sayfa çizilmeden önce çalışır (app/layout.tsx): seçilen boy ve tema ilk andan doğru görünür.
 * Ayar değişince saveView aynı kuralı uygular; birini değiştirirken ötekini de değiştir.
 */
export const VIEW_SCRIPT = `(function(){var v={};try{v=JSON.parse(localStorage.getItem("${VIEW_KEY}")||"{}")||{}}catch(e){}
var h=document.documentElement,night=v.theme==="gece"||(v.theme==="cihaz"&&matchMedia("(prefers-color-scheme: dark)").matches);
if(v.size&&v.size!=="normal")h.dataset.yazi=v.size;else delete h.dataset.yazi;
if(night)h.dataset.tema="gece";else delete h.dataset.tema;
document.querySelectorAll('meta[name="theme-color"]').forEach(function(m){m.content=night?"#14130E":"#F6EFE0"});})()`;

let current: View | null = null; // kayıt kapalıysa da seçim bu açılışta geçerli kalır
export function readView(): View {
  if (current) return current;
  try { return { ...DEFAULT_VIEW, ...JSON.parse(localStorage.getItem(VIEW_KEY) ?? "{}") }; } catch { return DEFAULT_VIEW; }
}

export function saveView(change: Partial<View>): View {
  const view = (current = { ...readView(), ...change });
  try { localStorage.setItem(VIEW_KEY, JSON.stringify(view)); } catch { /* kayıt kapalı */ }
  const root = document.documentElement;
  const night = view.theme === "gece" || (view.theme === "cihaz" && window.matchMedia("(prefers-color-scheme: dark)").matches);
  if (view.size === "normal") delete root.dataset.yazi; else root.dataset.yazi = view.size;
  if (night) root.dataset.tema = "gece"; else delete root.dataset.tema;
  document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]').forEach(m => { m.content = night ? "#14130E" : "#F6EFE0"; });
  return view;
}

/** Hafız kaydının çalma hızı */
export const playbackRate = (): number => (readView().slow ? 0.75 : 1);
