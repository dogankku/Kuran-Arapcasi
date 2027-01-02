"use client";
// Öğrencinin bütün kaydı (kelimeler, seri, hoca, alışkanlıklar, kendi çapaları) ve ona yazan işlemler tek yerde.
import { useCallback, useEffect, useMemo, useState } from "react";
import type { Answer } from "@/data/types";
import { dayOf } from "@/lib/day";
import { emptyProgress, emptyStreak, isDue, refreshStreak, touchStreak, updateProgress } from "@/lib/learning";
import { completeStep, emptyTutor, finishSession, recordCorrect, recordMistake, type Step, type TutorState } from "@/lib/tutor";
import { confusionOf, type Drill } from "@/lib/drills";
import { emptyHabits, logAnswer, logSession, profileOf, type Habits, type SessionLog, type Skill } from "@/lib/habits";
import { groupOf } from "@/lib/anchors";
import { clearUnfinished, readUnfinished } from "@/lib/resume";
import { WATCHED_KEYS, loadSnapshot, saveSnapshot, type Snapshot } from "@/lib/storage";

const EMPTY: Snapshot = { progress: {}, streak: emptyStreak(), tutor: emptyTutor(), name: "", habits: emptyHabits(), anchors: {} };

/** Cevabın ayrıntısı: ne kadar sürdü, yanlışsa hangi seçenek seçildi, hafıza çapasına bakıldı mı */
export type AnswerInfo = { ms: number; picked: string; cued?: boolean };
export type Learner = ReturnType<typeof useLearner>;

const memoryOf = (s: Snapshot) => profileOf(s.habits).memory;
/**
 * Çapaya bakarak bilinen kelime "zorlandım" sayılır: yakında, çapasız sorulur.
 * Duyduğunu tanıyamamak da kelimeyi unutmak değildir: aralık kısalır ama kelime baştan başlamaz.
 */
export const wordAnswer = (drill: Drill, correct: boolean, cued = false): Answer => (correct ? (cued ? "hard" : "known") : drill.skill === "dinleme" ? "hard" : "wrong");

export function useLearner() {
  const [snapshot, setSnapshot] = useState<Snapshot>(EMPTY);
  const [ready, setReady] = useState(false);
  const [saveFailed, setSaveFailed] = useState(false);
  const [today, setToday] = useState("");

  // Kayıt okunmadan hiçbir şey yazılmaz; yoksa açılışta boş kayıt eskisinin üzerine gelebilir.
  useEffect(() => {
    const loaded = loadSnapshot();
    // Dünden yarım kalan ders artık sürdürülmez; çalışılan süre alışkanlık kaydına geçer
    const left = readUnfinished();
    if (left?.stale) {
      loaded.habits = logSession(loaded.habits, { ...left.lesson, finished: false });
      clearUnfinished();
    }
    setSnapshot(loaded);
    setToday(dayOf());
    setReady(true);
    // Çalışmaya başlamış kullanıcı için tarayıcıdan kalıcı depolama istenir (bazı tarayıcılar izin sorar)
    if (Object.keys(loaded.progress).length) navigator.storage?.persist?.().catch(() => false);
  }, []);

  useEffect(() => {
    if (!ready) return;
    setSaveFailed(!saveSnapshot(snapshot));
  }, [snapshot, ready]);

  // Uygulama açık kalıp gün değişirse sayaçlar yenilenir; başka sekmedeki çalışma buraya da yansır.
  useEffect(() => {
    const wake = () => {
      if (document.visibilityState !== "visible") return;
      const day = dayOf();
      setToday(old => (old === day ? old : day));
      setSnapshot(s => { const streak = refreshStreak(s.streak); return streak === s.streak ? s : { ...s, streak }; });
    };
    const other = (event: StorageEvent) => { if (event.key && WATCHED_KEYS.includes(event.key)) setSnapshot(loadSnapshot()); };
    document.addEventListener("visibilitychange", wake);
    window.addEventListener("focus", wake);
    window.addEventListener("storage", other);
    return () => {
      document.removeEventListener("visibilitychange", wake);
      window.removeEventListener("focus", wake);
      window.removeEventListener("storage", other);
    };
  }, []);

  /** Kart cevabı */
  const answerWord = useCallback((id: number, answer: Answer, ms = 6000) => setSnapshot(s => ({
    ...s,
    progress: { ...s.progress, [id]: updateProgress(s.progress[id] ?? emptyProgress(), answer, new Date(), memoryOf(s)) },
    streak: touchStreak(s.streak),
    habits: logAnswer(s.habits, { skill: "anlam", correct: answer !== "wrong", ms, recall: isDue(s.progress[id]), anchor: groupOf(id, s.anchors) }),
  })), []);

  /** Alıştırma cevabı: eksik listesi, kelime takvimi, seri ve alışkanlık kaydı birlikte güncellenir. */
  const answerDrill = useCallback((drill: Drill, correct: boolean, info: AnswerInfo, step?: Step) => setSnapshot(s => ({
    ...s,
    // Eşleştirme tek bir konuya ait değildir: eksik listesine yazılmaz
    tutor: !drill.mistakeKey ? s.tutor : correct ? recordCorrect(s.tutor, drill.mistakeKey) : recordMistake(s.tutor, drill.mistakeKey, drill.mistakeLabel, step?.id),
    progress: drill.wordId
      ? { ...s.progress, [drill.wordId]: updateProgress(s.progress[drill.wordId] ?? emptyProgress(), wordAnswer(drill, correct, info.cued), new Date(), memoryOf(s)) }
      : s.progress,
    streak: touchStreak(s.streak),
    habits: logAnswer(s.habits, {
      // "Bilmiyorum" demek acele sayılmaz
      skill: drill.skill, correct, ms: info.picked ? info.ms : Math.max(3000, info.ms),
      recall: !!drill.wordId && isDue(s.progress[drill.wordId]), anchor: drill.wordId ? groupOf(drill.wordId, s.anchors) : undefined,
      confusion: confusionOf(drill, correct, info.picked, s.habits),
    }),
  })), []);

  /** Soru dışındaki çalışmalar: sesli okuma, ayeti anlama */
  const answerSkill = useCallback((skill: Skill, correct: boolean, ms = 10_000) => setSnapshot(s => ({
    ...s, streak: touchStreak(s.streak), habits: logAnswer(s.habits, { skill, correct, ms }),
  })), []);

  const setTutor = useCallback((change: (t: TutorState) => TutorState) => setSnapshot(s => ({ ...s, tutor: change(s.tutor) })), []);
  const setHabits = useCallback((change: (h: Habits) => Habits) => setSnapshot(s => ({ ...s, habits: change(s.habits) })), []);
  const stepDone = useCallback((step: Step, score: number, isReview: boolean) => setTutor(t => completeStep(t, step.id, score, isReview)), [setTutor]);
  /** Ders bitti ya da bırakıldı: süresi alışkanlık kaydına yazılır. `daily`: günün dersi tamamlandı. */
  const sessionEnd = useCallback((log: SessionLog, daily: boolean) => setSnapshot(s => ({
    ...s,
    tutor: log.finished && daily ? finishSession(s.tutor) : s.tutor,
    habits: logSession(s.habits, log),
  })), []);
  /** Öğrencinin kendi çapası; boş metin hazır çapaya döndürür. */
  const setAnchor = useCallback((id: number, text: string) => setSnapshot(s => {
    const anchors = { ...s.anchors };
    if (text) anchors[id] = text; else delete anchors[id];
    return { ...s, anchors };
  }), []);
  const setName = useCallback((name: string) => setSnapshot(s => ({ ...s, name: name.slice(0, 40) })), []);
  const replace = useCallback((next: Snapshot) => setSnapshot(next), []);

  const profile = useMemo(() => profileOf(snapshot.habits, new Date(), snapshot.tutor.minutes), [snapshot.habits, snapshot.tutor.minutes]);

  return useMemo(() => ({
    ...snapshot, snapshot, profile, ready, today, saveFailed,
    answerWord, answerDrill, answerSkill, setTutor, setHabits, stepDone, sessionEnd, setAnchor, setName, replace,
  }), [snapshot, profile, ready, today, saveFailed, answerWord, answerDrill, answerSkill, setTutor, setHabits, stepDone, sessionEnd, setAnchor, setName, replace]);
}
