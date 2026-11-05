/**
 * Student digital twin (runtime half). The weekly fit (scripts/ml/irt_fit.py) puts every student and question on one
 * scale: ability theta and difficulty b. From them the twin predicts P(correct) for any question, so the Study Agent
 * can pick questions in the "desirable difficulty" zone (about 70% chance: hard enough to learn, easy enough not to
 * discourage) and say how many the student should get right. Flagged questions are left out of daily missions.
 * Pure functions; no LLM; it never marks anything.
 */
export const TARGET_P = 0.7;
/** How strongly the zone counts against the NCERT-line need score (lines.linePriority is about 0..3). */
export const ZONE_WEIGHT = 1.5;
/** Too few answers behind an estimate: treat it as unknown. */
export const MIN_STUDENT_N = 20;

export interface QuestionStat {
  difficulty: number;
  flag: string | null;
}

export const pCorrect = (theta: number, b: number) => 1 / (1 + Math.exp(-(theta - b)));

/** 1 at the target chance, falling to 0 at 0% or 100%. */
export function zoneScore(p: number): number {
  return p <= TARGET_P ? p / TARGET_P : (1 - p) / (1 - TARGET_P);
}

/** Extra priority for a question for this student, or 0 when the twin has no estimate. */
export function twinBonus(theta: number | null, stat: QuestionStat | undefined): number {
  if (theta === null || !stat) return 0;
  return ZONE_WEIGHT * zoneScore(pCorrect(theta, stat.difficulty));
}

/** Questions a daily mission should skip: likely broken (wrong key) or so easy they teach nothing. */
export const skipInMission = (stat: QuestionStat | undefined) => stat?.flag === "negative_discrimination" || stat?.flag === "too_easy";

/** Expected number right (rounded) for the questions with an estimate, and how many had one. */
export function expectedRight(theta: number | null, ids: string[], stats: Map<string, QuestionStat>): { right: number; of: number } | null {
  if (theta === null) return null;
  let sum = 0;
  let of = 0;
  for (const id of ids) {
    const s = stats.get(id);
    if (!s) continue;
    sum += pCorrect(theta, s.difficulty);
    of++;
  }
  return of >= 5 ? { right: Math.round(sum), of } : null;
}
