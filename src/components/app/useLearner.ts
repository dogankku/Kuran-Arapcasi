"use client";
// Öğrencinin bütün kaydı (kelimeler, seri, hoca) ve ona yazan işlemler tek yerde.
import { useCallback, useEffect, useMemo, useState } from "react";
import type { Answer } from "@/data/types";
import { dayOf } from "@/lib/day";
import { emptyProgress, emptyStreak, refreshStreak, touchStreak, updateProgress } from "@/lib/learning";
import { completeStep, emptyTutor, finishSession, recordCorrect, recordMistake, type Drill, type Step, type TutorState } from "@/lib/tutor";
import { WATCHED_KEYS, loadSnapshot, saveSnapshot, type Snapshot } from "@/lib/storage";

const EMPTY: Snapshot = { progress: {}, streak: emptyStreak(), tutor: emptyTutor(), name: "" };

export type Learner = ReturnType<typeof useLearner>;

export function useLearner() {
  const [snapshot, setSnapshot] = useState<Snapshot>(EMPTY);
  const [ready, setReady] = useState(false);
  const [saveFailed, setSaveFailed] = useState(false);
  const [today, setToday] = useState("");

  // Kayıt okunmadan hiçbir şey yazılmaz; yoksa açılışta boş kayıt eskisinin üzerine gelebilir.
  useEffect(() => {
    const loaded = loadSnapshot();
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

  const answerWord = useCallback((id: number, answer: Answer) => setSnapshot(s => ({
    ...s,
    progress: { ...s.progress, [id]: updateProgress(s.progress[id] ?? emptyProgress(), answer) },
    streak: touchStreak(s.streak),
  })), []);

  /** Alıştırma cevabı: eksik listesi, kelime takvimi ve seri birlikte güncellenir. */
  const answerDrill = useCallback((drill: Drill, correct: boolean, step?: Step) => setSnapshot(s => ({
    ...s,
    tutor: correct ? recordCorrect(s.tutor, drill.mistakeKey) : recordMistake(s.tutor, drill.mistakeKey, drill.mistakeLabel, step?.id),
    progress: drill.wordId
      ? { ...s.progress, [drill.wordId]: updateProgress(s.progress[drill.wordId] ?? emptyProgress(), correct ? "known" : "wrong") }
      : s.progress,
    streak: touchStreak(s.streak),
  })), []);

  const setTutor = useCallback((change: (t: TutorState) => TutorState) => setSnapshot(s => ({ ...s, tutor: change(s.tutor) })), []);
  const stepDone = useCallback((step: Step, score: number, isReview: boolean) => setTutor(t => completeStep(t, step.id, score, isReview)), [setTutor]);
  const sessionDone = useCallback(() => setTutor(finishSession), [setTutor]);
  const setName = useCallback((name: string) => setSnapshot(s => ({ ...s, name: name.slice(0, 40) })), []);
  const replace = useCallback((next: Snapshot) => setSnapshot(next), []);

  return useMemo(() => ({
    ...snapshot, snapshot, ready, today, saveFailed,
    answerWord, answerDrill, setTutor, stepDone, sessionDone, setName, replace,
  }), [snapshot, ready, today, saveFailed, answerWord, answerDrill, setTutor, stepDone, sessionDone, setName, replace]);
}
