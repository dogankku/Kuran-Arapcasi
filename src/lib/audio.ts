// Ses: önce gerçek tilavet kaydı, kaydı olmayan kısa parçalarda cihazın Arapça sesi.
//  · Kelime kelime kayıt: Quran.com (audio.qurancdn.com/wbw)
//  · Ayet kaydı: Islamic Network (cdn.islamic.network)
import { getGlobalAyah } from "@/data/surahList";
import { PHRASE_PLACES } from "@/data/generated/phrases";
import { playbackRate } from "@/lib/view";

export interface Reciter { id: string; name: string; edition: string }

export const RECITERS: Reciter[] = [
  { id: "husary",  name: "Mahmud Halil Husarî",   edition: "ar.husary" },
  { id: "alafasy", name: "Mişârî Râşid",          edition: "ar.alafasy" },
  { id: "basit",   name: "Abdülbâsıt (murattal)", edition: "ar.abdulbasitmurattal" },
  { id: "muaiqly", name: "Mâhir el-Muaykılî",     edition: "ar.mahermuaiqly" },
];
export const DEFAULT_RECITER = "alafasy";
export const RECITER_STORAGE_KEY = "ayet-reciter-v1";

const pad3 = (n: number) => String(n).padStart(3, "0");

export type WordPlace = readonly [surah: number, ayah: number, word: number];

/** Kelime kelime tilavet kaydı; kelime sırası 1'den başlar. */
export function wordUrl([surah, ayah, word]: WordPlace): string {
  return `https://audio.qurancdn.com/wbw/${pad3(surah)}_${pad3(ayah)}_${pad3(word)}.mp3`;
}

export function ayahUrl(surah: number, ayah: number, reciterId = "husary"): string {
  const reciter = RECITERS.find(r => r.id === reciterId) ?? RECITERS[0];
  return `https://cdn.islamic.network/quran/audio/128/${reciter.edition}/${getGlobalAyah(surah, ayah)}.mp3`;
}

/** Arapça ifadenin tilavet kaydı adresleri; ifade Kur'an'da bu biçimiyle yoksa null. */
export function recitationOf(text: string): string[] | null {
  const place = PHRASE_PLACES[text.normalize("NFC").trim()];
  if (!place) return null;
  const [surah, ayah, first, last, whole] = place;
  if (whole) return [ayahUrl(surah, ayah)];
  return Array.from({ length: last - first + 1 }, (_, i) => wordUrl([surah, ayah, first + i]));
}

// ─── Otomatik ses ───────────────────────────────────────────────────────────

const SOUND_KEY = "ayet-otomatik-ses";
/** Kelime tanıtılınca ve cevaptan sonra ses kendiliğinden çalınsın mı? */
export const autoSound = (): boolean => { try { return localStorage.getItem(SOUND_KEY) !== "kapali"; } catch { return true; } };
export const setAutoSound = (on: boolean): void => { try { localStorage.setItem(SOUND_KEY, on ? "acik" : "kapali"); } catch { /* kayıt kapalı */ } };

// ─── Çalar ──────────────────────────────────────────────────────────────────
// Tek bir ses öğesi kullanılır: iOS, dokunuşla başlatılan öğenin sonraki kayıtları da çalmasına izin verir;
// her kayıt için yeni öğe açılsaydı ikincisi engellenirdi.

export type PlayResult = "bitti" | "durdu" | "hata";
let element: HTMLAudioElement | null = null;
let session: { done: (result: PlayResult) => void } | null = null;

export function stopAudio(): void {
  const ending = session;
  session = null;
  if (element) {
    element.onended = null;
    element.onerror = null;
    element.pause();
  }
  if (typeof window !== "undefined") window.speechSynthesis?.cancel();
  ending?.done("durdu");
}

export function playUrls(urls: readonly string[], done: (result: PlayResult) => void = () => {}, onTrack?: (index: number) => void): void {
  if (typeof window === "undefined") return;
  stopAudio();
  const own = { done };
  session = own;
  const audio = (element ??= new Audio());
  const finish = (result: PlayResult) => {
    if (session !== own) return;
    session = null;
    done(result);
  };
  let index = 0;
  const playCurrent = () => {
    if (session !== own) return;
    onTrack?.(index);
    audio.src = urls[index];
    audio.defaultPlaybackRate = audio.playbackRate = playbackRate();
    audio.play().catch((error: unknown) => {
      if ((error as Error)?.name !== "AbortError") finish("hata");
    });
    const upcoming = urls[index + 1];
    if (upcoming) {
      const preload = new Audio();
      preload.preload = "auto";
      preload.src = upcoming;
    }
  };
  audio.onerror = () => finish("hata");
  audio.onended = () => {
    index += 1;
    if (index < urls.length) playCurrent();
    else finish("bitti");
  };
  if (urls.length) playCurrent();
  else finish("bitti");
}

export function arabicVoice(): SpeechSynthesisVoice | null {
  if (typeof window === "undefined" || !window.speechSynthesis) return null;
  const voices = window.speechSynthesis.getVoices().filter(v => v.lang.toLowerCase().startsWith("ar"));
  return voices.find(v => v.localService) ?? voices[0] ?? null;
}

/** Kaydı olmayan kısa parçalar (tek hece, ek) için cihazın Arapça sesi. */
export function speakOnDevice(text: string, done: (result: PlayResult) => void = () => {}): void {
  if (typeof window === "undefined" || !window.speechSynthesis) { done("hata"); return; }
  stopAudio();
  const own = { done };
  session = own;
  const finish = (result: PlayResult) => {
    if (session !== own) return;
    session = null;
    done(result);
  };
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = "ar-SA";
  utterance.voice = arabicVoice();
  utterance.rate = 0.75;
  utterance.onend = () => finish("bitti");
  utterance.onerror = () => finish("hata");
  window.speechSynthesis.speak(utterance);
}
