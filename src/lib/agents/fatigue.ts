/**
 * Fatigue check (part of the wellbeing side): does this student's accuracy drop late in a sitting? Uses the time
 * each answer was given, from the start of the test, over recent tests. If accuracy after the drop point is clearly
 * lower than in the first FRESH_MINUTES, the mission is split into parts with a break. Deterministic; a suggestion
 * only, never a restriction.
 */
export const FRESH_MINUTES = 30;
export const MIN_ANSWERS = 15;
export const DROP = 0.15;
const BUCKET = 10;

export interface TimedAnswer {
  minute: number;
  correct: boolean;
}

/** Minute after which the student should take a break, or null when no clear drop is seen. */
export function breakAfter(answers: TimedAnswer[]): number | null {
  const early = answers.filter((a) => a.minute < FRESH_MINUTES);
  if (early.length < MIN_ANSWERS) return null;
  const base = early.filter((a) => a.correct).length / early.length;
  for (let from = FRESH_MINUTES; from <= 150; from += BUCKET) {
    const late = answers.filter((a) => a.minute >= from);
    if (late.length < MIN_ANSWERS) return null;
    const acc = late.filter((a) => a.correct).length / late.length;
    if (base - acc >= DROP) return from;
  }
  return null;
}
