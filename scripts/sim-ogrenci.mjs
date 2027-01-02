// Hocanın uyarlamasını dener: farklı öğrenci tipleri haftalarca çalıştırılır, planın nasıl değiştiği yazdırılır.
//   npm run benzetim
import { PATH, completeStep, emptyTutor, finishSession, recordCorrect, recordMistake } from "@/lib/tutor";
import { groupOf } from "@/lib/anchors";
import { anchorDrills, confusionOf, contrastDrills, drillsForMistakes, reviewDrills, skillDrills, stepDrills } from "@/lib/drills";
import { emptyHabits, logAnswer, logSession, profileOf, walkPath } from "@/lib/habits";
import { PATHS_BY_SURAH } from "@/data/loci";
import { baseMinutes, buildDailyPlan, planLabel, skillWeights, totalMinutes } from "@/lib/plan";
import { decisionsOf, insightOf } from "@/lib/coach";
import { dayOf } from "@/lib/day";
import { dueWords, emptyProgress, isDue, isStudied, knownIds, updateProgress, wordById } from "@/lib/learning";

const RealDate = Date;
let clock = new RealDate(2027, 0, 4, 21, 0).getTime();
globalThis.Date = class extends RealDate {
  constructor(...args) { if (args.length) super(...args); else super(clock); }
  static now() { return clock; }
};

/** Her öğrencinin doğru yapma olasılığı beceriye, çalışma düzenine ve hızına göre değişir. */
const PEOPLE = [
  { name: "Düzenli ve iyi", comes: () => true, skill: () => 0.93, seconds: 4, finishes: 1 },
  { name: "Dinlemede zayıf", comes: () => true, skill: s => (s === "dinleme" ? 0.45 : 0.9), seconds: 6, finishes: 1 },
  { name: "Unutkan, yavaş", comes: day => day % 2 === 0, skill: (s, due) => (due ? 0.5 : 0.75), seconds: 10, finishes: 0.9 },
  { name: "Aceleci, yarım bırakan", comes: day => day % 7 < 4, skill: () => 0.6, seconds: 1.6, finishes: 0.3 },
  { name: "İki hafta ara veren", comes: day => day < 14 || day > 27, skill: () => 0.88, seconds: 5, finishes: 1 },
];
const verbose = process.argv[2];

for (const person of PEOPLE) {
  if (verbose && !person.name.startsWith(verbose)) continue;
  clock = new RealDate(2027, 0, 4, 21, 0).getTime();
  let state = { ...emptyTutor(), placementDone: true };
  let progress = {};
  let habits = emptyHabits();
  console.log(`\n━━ ${person.name}`);
  for (let day = 0; day < 42; day++) {
    clock = new RealDate(2027, 0, 4 + day, 21, 0).getTime();
    if (!person.comes(day)) continue;
    const profile = profileOf(habits, new Date(), state.minutes);
    const plan = buildDailyPlan({ state, progress, habits, profile });
    if ([0, 1, 3, 7, 14, 21, 28, 35, 41].includes(day) || verbose) {
      console.log(`\n${day + 1}. gün · ${totalMinutes(plan)} dk (hedef ${profile.minutes}, hız ${profile.tempo.toFixed(2)}) · öğrenilen ${knownIds(progress).length}, tekrar bekleyen ${dueWords(progress).length}`);
      console.log(`   Hoca: ${insightOf({ name: "", state, progress, habits, profile })}`);
      for (const item of plan) console.log(`   - ${planLabel(item)} (${item.minutes} dk)${item.why ? `  ← ${item.why}` : ""}`);
    }
    const startedAt = clock;
    const finishes = Math.random() < person.finishes;
    const weights = skillWeights(profile);
    for (const item of finishes ? plan : plan.slice(0, Math.ceil(plan.length / 2))) {
      const drills = item.type === "step" ? stepDrills(item.step, item.wordIds, weights)
        : item.type === "words-review" ? reviewDrills(item.wordIds.map(id => wordById.get(id)), progress, weights, item.gentle)
        : item.type === "anchors" ? anchorDrills(item.wordIds.map(id => wordById.get(id)))
        : item.type === "mistakes" ? drillsForMistakes(item.keys) : item.type === "contrast" ? contrastDrills(item.pairs)
        : item.type === "skill" ? skillDrills(item.skill, state, progress) : [];
      if (item.type === "passage") { habits = { ...habits, passages: { ...habits.passages, [`${item.surah}:${item.ayah}`]: 2 } }; clock += 60_000; continue; }
      if (item.type === "path") {
        const stations = PATHS_BY_SURAH[item.surah].stations.length;
        habits = walkPath(habits, item.surah, Math.random() < person.skill("ayet", item.recall) ? [] : [1], stations);
        clock += 120_000;
        continue;
      }
      if (item.type === "anchors") habits = { ...habits, refreshed: { ...habits.refreshed, ...Object.fromEntries(item.wordIds.map(id => [id, dayOf()])) } };
      let right = 0;
      for (const d of drills) {
        const due = !!d.wordId && isDue(progress[d.wordId]);
        const weakAnchor = d.wordId && due && groupOf(d.wordId, {}) === "b";
        const correct = Math.random() < person.skill(d.skill, due) * (weakAnchor ? 0.8 : 1);
        const ms = person.seconds * 1000 * (0.6 + Math.random() * 0.8);
        clock += ms + 4000;
        right += correct ? 1 : 0;
        const picked = correct ? d.answer : d.options.find(o => o !== d.answer) ?? "";
        const memory = profileOf(habits).memory;
        // Ses benzerliğiyle kurulan çapalar biraz daha zayıf tutar
        habits = logAnswer(habits, { skill: d.skill, correct, ms, recall: due, confusion: confusionOf(d, correct, picked, habits), anchor: d.wordId ? groupOf(d.wordId, {}) : undefined });
        if (d.mistakeKey) state = correct ? recordCorrect(state, d.mistakeKey) : recordMistake(state, d.mistakeKey, d.mistakeLabel);
        if (d.wordId) progress = { ...progress, [d.wordId]: updateProgress(progress[d.wordId] ?? emptyProgress(), correct ? "known" : d.skill === "dinleme" ? "hard" : "wrong", new Date(), memory) };
      }
      if (item.type === "step") {
        clock += item.step.kind === "words" ? 90_000 : 120_000; // anlatım
        const open = item.step.kind === "words" ? item.step.wordIds.filter(id => !isStudied(progress[id])) : [];
        if (right / drills.length >= 0.6 && !open.length) state = completeStep(state, item.step.id, right / drills.length, !!item.isReview);
      }
    }
    habits = logSession(habits, { startedAt, minutes: (clock - startedAt) / 60_000, planned: totalMinutes(plan), base: baseMinutes(plan), finished: finishes });
    if (finishes) state = finishSession(state);
  }
  const profile = profileOf(habits, new Date(), state.minutes);
  console.log(`\n   6 hafta sonunda: ${knownIds(progress).length} kelime, ${Object.keys(state.done).length}/${PATH.length} ders`);
  for (const d of decisionsOf({ name: "", state, progress, habits, profile })) console.log(`   · ${d.title}: ${d.text}`);
}
