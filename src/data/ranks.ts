import type { IconName } from "@/components/Icon";
export interface Rank {
  min: number;
  title: string;
  arabic: string;
  icon: IconName;
  color: string;
  desc: string;
}

export const RANKS: Rank[] = [
  { min:   0, title: "Yeni Başlayan", arabic: "مبتدئ",         icon: "filiz", color: "#6E6250", desc: "Kur'an yolculuğuna hoş geldin!" },
  { min:  10, title: "Talebe",        arabic: "طالب",           icon: "elif", color: "#2F7A3A", desc: "10 kelime — iyi bir başlangıç!" },
  { min:  25, title: "Mürid",         arabic: "مريد",           icon: "tesbih", color: "#1F6FA8", desc: "25 kelime — sağlam temeller attın." },
  { min:  50, title: "Zâkir",         arabic: "ذاكر",           icon: "ayet", color: "#85650F", desc: "50 kelime — Kur'an'ın büyük bölümünü anlıyorsun!" },
  { min:  75, title: "Kâri",          arabic: "قارئ",           icon: "kitap", color: "#B4561E", desc: "75 kelime — gerçek bir okuyucu oluyorsun." },
  { min: 100, title: "Hafız Adayı",   arabic: "حافظ مبتدئ",    icon: "yildiz8", color: "#7A5C12", desc: "100 kelime — Kur'an'ın %70'ini anlıyorsun!" },
  { min: 150, title: "Ârif",          arabic: "عارف",           icon: "kandil", color: "#B8461E", desc: "150 kelime — derin anlayışa ulaşıyorsun." },
  { min: 200, title: "Âlim",          arabic: "عالِم",          icon: "mihrap", color: "#7A3E9A", desc: "200 kelime — gerçek bir ilim ehli." },
  { min: 250, title: "Müfessir",      arabic: "مفسِّر",         icon: "cami", color: "#A85A12", desc: "250 kelime — neredeyse tam anlama!" },
  { min: 300, title: "Kur'an Dostu",  arabic: "صديق القرآن",   icon: "hilal", color: "#0E5E4A", desc: "300 kelime — Kur'an'ın %90'ını anlıyorsun! Tebrikler!" },
];

export function getRank(learned: number): Rank {
  let rank = RANKS[0];
  for (const r of RANKS) {
    if (learned >= r.min) rank = r;
    else break;
  }
  return rank;
}

export function getNextRank(learned: number): Rank | null {
  for (const r of RANKS) {
    if (learned < r.min) return r;
  }
  return null;
}
