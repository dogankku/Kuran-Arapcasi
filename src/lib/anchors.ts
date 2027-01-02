// Hafıza çapaları: kart, ders anlatımı, ipucu, sorular ve hocanın kararları aynı kaynağı kullanır.
import type { Word } from "@/data/types";
import { ANCHORS, type AnchorKind } from "@/data/anchors";
import type { Station } from "@/data/loci";
import { imgSrc } from "@/lib/asset";

/** Öğrencinin kendi yazdığı çapalar: kelime numarası → sahne */
export type OwnAnchors = Record<number, string>;
/** Ne kadar tuttuğu ayrı ayrı izlenen çapa türleri */
export type AnchorGroup = AnchorKind | "kendi";
export const ANCHOR_GROUPS: AnchorGroup[] = ["a", "b", "y", "kendi"];
/** tag: kartın üstünde, how: cümle içinde ("ses benzerliğiyle hatırlıyorsun") */
export const GROUP_INFO: Record<AnchorGroup, { tag: string; how: string }> = {
  a: { tag: "Türkçedeki akrabası", how: "Türkçedeki akrabasıyla" },
  b: { tag: "yalnız ses benzerliği", how: "ses benzerliğiyle" },
  y: { tag: "bildiğin söz", how: "bildiğin dua ve ayetle" },
  kendi: { tag: "senin çapan", how: "kendi yazdığın çapayla" },
};
export const groupTitle = (group: AnchorGroup): string => { const { how } = GROUP_INFO[group]; return how.charAt(0).toLocaleUpperCase("tr-TR") + how.slice(1); };
export const OWN_LIMIT = 160;

export type Anchor = { key: string; kind: AnchorKind; scene: string };
export function anchorOf(id: number): Anchor {
  const [key, kind, scene] = ANCHORS[id];
  return { key, kind, scene };
}
export const groupOf = (id: number, own: OwnAnchors): AnchorGroup => (own[id] ? "kendi" : anchorOf(id).kind);

/** Kartın resmi: özgün kart görseli, o yoksa çapanın simgesi */
export const pictureOf = (word: Word): string => imgSrc(word.art ? `/art/${word.art}.webp` : `/capa/${ANCHORS[word.id][3]}.svg`);

/** Hafıza yolundaki durağın resmi */
export const stationPicture = (station: Station): string => imgSrc(station.picture.startsWith("art/") ? `/${station.picture}.webp` : `/capa/${station.picture}.svg`);

/** Sahnenin parçaları; yıldızlar arasındaki bölüm kelimenin anlamıdır. */
export const sceneParts = (scene: string): { text: string; meaning: boolean }[] =>
  scene.split("*").map((text, i) => ({ text, meaning: i % 2 === 1 })).filter(part => part.text);

const GAP = "____";
/** Anlamı boş bırakılmış sahne: ipucunda ve soruda cevabı ele vermez. */
export const maskScene = (scene: string): string => scene.replace(/\*[^*]+\*/g, GAP);

/** Öğrencinin yazdığı sahnede kelimenin anlamı geçiyorsa (ekleriyle birlikte) gizler. */
export function maskOwn(text: string, meaning: string): string {
  const parts = meaning.replace(/\([^)]*\)/g, " ").split(/[/,;:]/).map(part => part.trim()).filter(part => part.length >= 2);
  // Kısa kelimede ("bu", "su") ek aranmaz; yoksa "bulut" da gizlenirdi
  const pattern = (part: string) => `(^|[^\\p{L}])${part.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}${part.length < 4 ? "(?![\\p{L}])" : "[\\p{L}']*"}`;
  return parts.reduce((out, part) => out.replace(new RegExp(pattern(part), "giu"), `$1${GAP}`), text);
}
