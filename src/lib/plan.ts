// Günlük plan: hoca, öğrencinin alışkanlıklarına bakıp o günün dersini kurar ve her bölümün nedenini söyler.
import type { ProgressMap } from "@/data/types";
import { PASSAGES } from "@/data/generated/passages";
import { dayOf, daysBetween } from "@/lib/day";
import { dueWords, isStudied, wordById } from "@/lib/learning";
import { READING_SHARE, SKILLS, SKILL_INFO, topConfusions, type Confusion, type Habits, type Profile, type Skill } from "@/lib/habits";
import { canContrast, canWorkOn, studiedMistakes, type Weights } from "@/lib/drills";
import { PATH, letterByChar, nextSteps, stepOf, type Step, type TutorState } from "@/lib/tutor";

export type PlanItem = {
  /** Yaklaşık süre, dakika (öğrencinin hızına göre) */
  minutes: number;
  /** Aynı bölümün ortalama öğrencideki süresi; verilmezse `minutes` ile aynıdır */
  base?: number;
  /** Hocanın bu bölümü neden seçtiği */
  why?: string;
} & (
  | { type: "step"; step: Step; isReview?: boolean; /** Dersin bugün çalışılacak kelimeleri */ wordIds?: number[] }
  | { type: "words-review"; wordIds: number[]; /** Aradan sonra: kolay sorularla */ gentle?: boolean }
  | { type: "mistakes"; keys: string[] }
  | { type: "contrast"; pairs: Confusion[] }
  | { type: "skill"; skill: Skill }
  | { type: "passage"; surah: number; ayah: number }
);

export type PlanInput = { state: TutorState; progress: ProgressMap; habits: Habits; profile: Profile; today?: string };

const clamp = (x: number, low: number, high: number) => Math.min(high, Math.max(low, x));
const percentOf = (x: number) => `%${Math.round(x * 100)}`;

/** Son çalışmadan beri geçen gün; alışkanlık kaydı yoksa (eski sürümden gelen öğrenci) son derse bakılır. */
export const daysAway = (state: TutorState, profile: Profile, today: string = dayOf()): number | null =>
  profile.gap ?? (state.lastSessionAt ? daysBetween(dayOf(state.lastSessionAt), today) : null);
/** Bu kadar gün ara verildiyse dönüş dersi kısa ve kolay olur */
const LONG_BREAK = 4;
export const isReturning = (state: TutorState, profile: Profile, today?: string): boolean => (daysAway(state, profile, today) ?? 0) >= LONG_BREAK;

/** Bugünün süresi: hocaya bırakıldıysa alışkanlıktan, yoksa öğrencinin seçtiği. Aradan dönüşte hoca dersi kısa tutar. */
export const planBudget = (state: TutorState, habits: Habits, profile: Profile, today?: string): number =>
  (!habits.auto ? state.minutes : isReturning(state, profile, today) ? Math.min(15, profile.minutes) : profile.minutes);

/** Zayıf becerinin soruları artar, güçlü olanlarınki azalır. */
export function skillWeights(profile: Profile): Weights {
  const weights: Weights = {};
  for (const s of profile.skills) {
    if (s.level === "zayif") weights[s.skill] = 2.5;
    else if (s.level === "guclu") weights[s.skill] = 0.6;
    else if (profile.focus?.skill === s.skill) weights[s.skill] = 1.6;
  }
  return weights;
}

/** Bir derste sorulacak en çok tekrar kelimesi: sürenin yaklaşık üçte biri, öğrencinin cevap hızına göre */
const reviewLimit = (budget: number, profile: Profile): number => clamp(Math.round((budget * 0.35 * 60) / profile.secondsPerAnswer), 6, 30);

/** Yeni kelime durdurulsun mu? Tekrarlar birikmişse ya da kelimeler unutuluyorsa önce eldekiler yerleşir. */
export function holdReason(progress: ProgressMap, profile: Profile, budget: number, today: string = dayOf()): string | null {
  const due = dueWords(progress, today).length;
  if (due > reviewLimit(budget, profile) + 15) return `${due} kelimenin tekrarı birikti; onlar azalana kadar yeni kelime yok.`;
  if (profile.recall !== null && profile.recall < 0.65) return `Tekrarda kelimelerin ${percentOf(profile.recall)} kadarını hatırladın; yenilerden önce bunları oturtuyoruz.`;
  return null;
}

/** Yeni ders hangi yoldan? Son derslerin dağılımı, öğrencinin amacına göre istenen paya yaklaştırılır. */
function chooseTracks(state: TutorState, share: number): () => "okuma" | "anlama" {
  const recent = PATH.filter(s => state.done[s.id] && !state.done[s.id].viaPlacement)
    .sort((a, b) => state.done[b.id].at.localeCompare(state.done[a.id].at)).slice(0, 10);
  let reading = recent.filter(s => s.track === "okuma").length;
  let all = recent.length;
  return () => {
    const track = reading < share * (all + 1) ? "okuma" : "anlama";
    all += 1;
    if (track === "okuma") reading += 1;
    return track;
  };
}

export function confusionLabel(c: Confusion): string {
  if (c.kind === "harf") return `${letterByChar[c.a].name} ile ${letterByChar[c.b].name}`;
  if (c.kind === "kelime") return `${wordById.get(Number(c.a))!.arabic} ile ${wordById.get(Number(c.b))!.arabic}`;
  return `${c.a} ile ${c.b}`;
}

/** Kelimelerinin çoğu çalışılmış, henüz "anladım" denmemiş ayetler; en tanıdık olan önce. */
export function readablePassages(progress: ProgressMap, habits: Habits): { surah: number; ayah: number; share: number }[] {
  return PASSAGES.map(([surah, ayah, ...ids]) => ({ surah, ayah, share: ids.filter(id => id && isStudied(progress[id])).length / ids.length }))
    .filter(p => p.share >= 0.8 && habits.passages[`${p.surah}:${p.ayah}`] !== 2)
    .sort((a, b) => Number(habits.passages[`${a.surah}:${a.ayah}`] !== undefined) - Number(habits.passages[`${b.surah}:${b.ayah}`] !== undefined) || b.share - a.share);
}

export function buildDailyPlan({ state, progress, habits, profile, today = dayOf() }: PlanInput): PlanItem[] {
  const budget = planBudget(state, habits, profile, today);
  const plan: PlanItem[] = [];
  let left = budget;
  const add = (item: PlanItem) => { plan.push(item); left -= item.minutes; };
  const minutesFor = (questions: number) => Math.max(1, Math.round((questions * profile.secondsPerAnswer) / 60));
  /** Ders süresi öğrencinin hızıyla ölçeklenir: çabuk bitiren aynı sürede daha çok ders görür */
  const paced = (base: number) => ({ base, minutes: Math.max(1, Math.round(base * profile.tempo)) });

  // 1) Tekrar günü gelen kelimeler: sürenin en çok üçte biri
  const due = dueWords(progress, today);
  const limit = reviewLimit(budget, profile);
  const review = due.slice(0, limit).map(w => w.id);
  const rest = isReturning(state, profile, today);
  if (review.length) {
    add({
      type: "words-review", wordIds: review, gentle: rest, minutes: minutesFor(review.length),
      why: rest ? "Aradan sonra hafif başlıyoruz: kolay sorularla hatırlatma."
        : due.length > limit ? `${due.length} kelime birikmiş; bugün en geciken ${limit} tanesi.` : "Unutmadan hemen önce tekrar: kalıcı hafızanın yolu.",
    });
  }

  // 2) Karıştırılan ikililer yan yana
  const pairs = topConfusions(habits, 2).filter(canContrast);
  if (pairs.length) {
    const times = pairs.reduce((sum, p) => sum + p.count, 0);
    add({ type: "contrast", pairs, minutes: 2, why: pairs.length === 1 ? `Son günlerde ${times} kez karıştı; ikisini yan yana çalışacağız.` : `${pairs.map(confusionLabel).join(", ")}: yan yana çalışacağız.` });
  }

  // 3) Düzelmeyen yanlışlar (kelimelerin kendi takvimi var, karışan ikililer yukarıda)
  const covered = new Set(pairs.flatMap(p => (p.kind === "harf" ? [`letter:${p.a}`, `letter:${p.b}`] : p.kind === "kural" ? [`rule:${p.a}`, `rule:${p.b}`] : [])));
  const mistakes = studiedMistakes(state).filter(m => !m.key.startsWith("word:") && !covered.has(m.key)).slice(0, 4);
  if (mistakes.length >= 2) add({ type: "mistakes", keys: mistakes.map(m => m.key), minutes: 2, why: "Yanlış yaptığın konular, doğrusu oturana kadar geri gelir." });

  // 4) Tekrar günü gelen dersler (kelime derslerinin kendi takvimi var)
  const dueSteps = Object.entries(state.review)
    .filter(([, r]) => dayOf(r.due) <= today)
    .sort((a, b) => a[1].due.localeCompare(b[1].due))
    .map(([id]) => stepOf(id))
    .filter((s): s is Step => !!s && s.kind !== "words")
    .slice(0, budget < 15 ? 0 : budget <= 30 ? 1 : 2);
  for (const step of dueSteps) add({ type: "step", step, isReview: true, ...paced(Math.max(2, step.minutes - 2)), why: "Tekrar günü gelen ders." });

  // Zayıf beceri çalışması ve günün ayeti sona konur; süreleri şimdiden ayrılır
  const focus = profile.ready && budget >= 10 ? profile.focus : null;
  const askedToday = focus ? habits.answers.filter(r => SKILLS[r[1]] === focus.skill && dayOf(r[0] * 60_000) === today).length : 0;
  const focusReady = focus && askedToday < 12 && canWorkOn(focus.skill, state, progress);
  const passage = budget >= 10 ? readablePassages(progress, habits)[0] : undefined;
  left -= (focusReady ? 2 : 0) + (passage ? 1 : 0);

  // 5) Yeni dersler
  const hold = holdReason(progress, profile, budget, today);
  const queue = { okuma: nextSteps(state, progress, "okuma", 8), anlama: nextSteps(state, progress, "anlama", 20).filter(s => !hold || s.kind !== "words") };
  const next = chooseTracks(state, READING_SHARE[habits.goal ?? "namaz"]);
  const maxWordLessons = budget >= 40 ? 3 : 2;
  let wordLessons = 0;
  let fresh = 0;
  let holdSaid = !hold || !nextSteps(state, progress, "anlama", 1).some(s => s.kind === "words");
  while (fresh < 10 && (fresh === 0 || left >= 3 * profile.tempo)) {
    let track = next();
    if (!queue[track].length) track = track === "okuma" ? "anlama" : "okuma";
    const step = queue[track].shift();
    if (!step) break;
    if (step.kind === "words") {
      if (wordLessons === maxWordLessons) continue;
      wordLessons += 1;
      // Derste tanıtılacak yeni kelime sayısı, kelimelerin ne kadar kolay yerleştiğine bağlıdır
      const open = step.wordIds!.filter(id => !isStudied(progress[id]));
      const parts = open.length - profile.newWords <= 2 ? 1 : Math.ceil(open.length / profile.newWords);
      const part = open.slice(0, Math.ceil(open.length / parts));
      add({
        type: "step", step, wordIds: part, ...paced(Math.max(2, Math.round(part.length * 0.6))),
        why: parts === 1 ? undefined : profile.newWords <= 4 ? `Kelimeler yavaş yerleşiyor; dersi bölüp bugün ${part.length} kelime alıyoruz.` : `Uzun bir ders; ikiye bölüp bugün ${part.length} kelime alıyoruz.`,
      });
    } else {
      add({ type: "step", step, ...paced(step.minutes), why: holdSaid ? undefined : hold! });
      holdSaid = true;
    }
    fresh += 1;
  }

  // Yeni ders az kaldıysa (ör. yeni kelimeye ara verildiyse) kalan süre birikmiş tekrarlara gider
  const first = plan[0];
  if (first?.type === "words-review" && left >= 3 && due.length > review.length) {
    first.wordIds = due.slice(0, Math.min(60, review.length + Math.floor((left * 60) / profile.secondsPerAnswer))).map(w => w.id);
    first.minutes = minutesFor(first.wordIds.length);
    if (!rest) first.why = first.wordIds.length < due.length ? `${due.length} kelime birikmiş; bugün en geciken ${first.wordIds.length} tanesi.` : "Biriken tekrarları bugün bitiriyoruz.";
  }

  // 6) Zayıf beceri, 7) günün ayeti
  if (focus && focusReady) {
    plan.push({
      type: "skill", skill: focus.skill, minutes: 2,
      why: focus.level === "zayif" ? `Doğru oranın ${percentOf(focus.accuracy)}: şu an en çok burada zorlanıyorsun.` : `Doğru oranın ${percentOf(focus.accuracy)}; biraz daha çalışınca oturacak.`,
    });
  }
  if (passage) plan.push({ type: "passage", surah: passage.surah, ayah: passage.ayah, minutes: 1, why: "Öğrendiğin kelimelerle anlayabileceğin bir ayet." });
  return plan;
}

export const totalMinutes = (plan: PlanItem[]): number => plan.reduce((sum, item) => sum + item.minutes, 0);
export const baseMinutes = (plan: PlanItem[]): number => plan.reduce((sum, item) => sum + (item.base ?? item.minutes), 0);

export function planLabel(item: PlanItem): string {
  switch (item.type) {
    case "step": return `${item.isReview ? "Tekrar: " : ""}${item.step.title}${item.wordIds && item.wordIds.length < (item.step.wordIds?.length ?? 0) ? ` (${item.wordIds.length} kelime)` : ""}`;
    case "words-review": return `Kelime tekrarı: ${item.wordIds.length} kelime`;
    case "mistakes": return "Zorlandığın konular";
    case "contrast": return item.pairs.length === 1 ? `Karıştırdıkların: ${confusionLabel(item.pairs[0])}` : "Karıştırdıkların";
    case "skill": return `Güçlendirme: ${SKILL_INFO[item.skill].title.toLocaleLowerCase("tr-TR")}`;
    case "passage": return "Günün ayeti";
  }
}
