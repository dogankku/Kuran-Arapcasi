import type { IconName } from "@/components/Icon";

export interface Rank { min: number; title: string; arabic: string; icon: IconName; desc: string }

/** Rütbeler müfredatın dönüm noktalarına bağlıdır; oranlar kelimeleri sırayla öğrenenler içindir. */
export const RANKS: Rank[] = [
  { min: 0,   title: "Yeni Başlayan",   arabic: "مُبْتَدِئ",          icon: "filiz",   desc: "Kur'an yolculuğuna hoş geldin." },
  { min: 28,  title: "Talebe",          arabic: "طَالِب",             icon: "elif",    desc: "Fâtiha'nın bütün kelimeleri kadar yol aldın." },
  { min: 80,  title: "Devamlı Talebe",  arabic: "طَالِبٌ مُوَاظِب",   icon: "tesbih",  desc: "Kısa surelerin yarısı geride; çalışmak alışkanlık oldu." },
  { min: 158, title: "Namaz Yolcusu",   arabic: "مُصَلٍّ فَاهِم",     icon: "mihrap",  desc: "Namaz surelerinin kelimeleri tamam: Kur'an metninin yaklaşık %42'si." },
  { min: 240, title: "Okuyucu",         arabic: "قَارِئ",             icon: "kitap",   desc: "Her sayfada tanıdık kelimeler çoğunlukta." },
  { min: 318, title: "Kelime Ustası",   arabic: "حَافِظُ الْكَلِمَات", icon: "kandil",  desc: "En sık kelimeler tamam: yaklaşık %71." },
  { min: 498, title: "Derin Okuyucu",   arabic: "قَارِئٌ مُتَدَبِّر", icon: "yildiz8", desc: "Kıssa ve hüküm kelimeleri tamam: yaklaşık %80." },
  { min: 686, title: "Kur'an Dostu",    arabic: "صَدِيقُ الْقُرْآنِ", icon: "hilal",   desc: "Bütün kartlar tamam: yaklaşık %84. Bundan sonrası okuyarak gelir." },
];

export function getRank(known: number): Rank {
  return [...RANKS].reverse().find(r => known >= r.min) ?? RANKS[0];
}
export function getNextRank(known: number): Rank | null {
  return RANKS.find(r => known < r.min) ?? null;
}
