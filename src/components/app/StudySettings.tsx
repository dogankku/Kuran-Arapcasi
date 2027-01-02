"use client";
// Öğrencinin hocaya söylediği iki şey: amacı ve günlük süresi. İkisi de sonradan değiştirilebilir.
import { GOALS } from "@/lib/habits";
import type { Learner } from "@/components/app/useLearner";

export const MINUTES = [10, 15, 25, 40, 60];

export function GoalChoice({ learner, onPick }: { learner: Learner; onPick?: () => void }) {
  return (
    <div className="grid gap-2" role="group" aria-label="Amacın">
      {GOALS.map(goal => {
        const on = learner.habits.goal === goal.id;
        return (
          <button key={goal.id} type="button" aria-pressed={on} onClick={() => { learner.setHabits(h => ({ ...h, goal: goal.id })); onPick?.(); }}
            className={`card-soft px-4 py-3 text-start cursor-pointer ${on ? "!border-leaf !bg-mint" : ""}`}>
            <span className="block font-semibold text-lg leading-snug">{goal.title}</span>
            <span className="block text-muted leading-snug">{goal.text}</span>
          </button>
        );
      })}
    </div>
  );
}

export function TimeChoice({ learner }: { learner: Learner }) {
  const { habits, tutor, profile } = learner;
  return (
    <div>
      <button type="button" aria-pressed={habits.auto} onClick={() => learner.setHabits(h => ({ ...h, auto: true }))}
        className={`card-soft w-full px-4 py-3 mb-2 text-start cursor-pointer ${habits.auto ? "!border-leaf !bg-mint" : ""}`}>
        <span className="block font-semibold">Hoca belirlesin: {profile.minutes} dakika</span>
        <span className="block text-muted text-sm leading-snug">Gerçekten ayırabildiğin süreye ve dersleri bitirme alışkanlığına göre değişir.</span>
      </button>
      <div className="grid grid-cols-5 gap-1.5" role="group" aria-label="Günlük süre">
        {MINUTES.map(m => {
          const on = !habits.auto && tutor.minutes === m;
          return (
            <button key={m} type="button" aria-pressed={on} onClick={() => { learner.setHabits(h => ({ ...h, auto: false })); learner.setTutor(t => ({ ...t, minutes: m })); }}
              className={`chip justify-center !px-1 min-h-11 ${on ? "chip-on" : ""}`}>{m} dk</button>
          );
        })}
      </div>
    </div>
  );
}
