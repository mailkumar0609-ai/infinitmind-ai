/**
 * Early warning for burnout or a sudden drop, from the student's own activity and test scores. Plain rules, no AI.
 * This is general study guidance, not medical advice; the app points to a helpline for anyone in distress.
 */

export type WellbeingNudge = "none" | "comeBack" | "scoreDip" | "restDay";

export interface ActivityDay {
  day: string; // YYYY-MM-DD (India)
  active: boolean;
}

export interface TestScore {
  at: string; // ISO submitted time
  percent: number; // 0–100
}

/** Active days in the last 7 that count as "used to studying" before a drop. */
export const USUAL_DAYS = 5;
/** Score drop, in points, between the average of the earlier tests and the last three. */
export const SCORE_DIP_POINTS = 10;
/** Consecutive active days after which one rest day is suggested. */
export const LONG_STREAK = 14;

/**
 * `days` is the last 21 days, oldest first. Picks the most important nudge, first match wins:
 * a long streak (rest), then a sudden drop in activity (come back), then a score dip.
 */
export function wellbeingNudge(days: ActivityDay[], scores: TestScore[]): WellbeingNudge {
  const ordered = [...days].sort((a, b) => a.day.localeCompare(b.day));
  let streak = 0;
  for (let i = ordered.length - 1; i >= 0 && ordered[i].active; i--) streak++;
  if (streak >= LONG_STREAK) return "restDay";

  const last3 = ordered.slice(-3);
  const prev7 = ordered.slice(-10, -3);
  const usualActive = prev7.filter((d) => d.active).length;
  if (usualActive >= USUAL_DAYS && last3.every((d) => !d.active)) return "comeBack";

  const sorted = [...scores].sort((a, b) => a.at.localeCompare(b.at));
  if (sorted.length >= 5) {
    const recent = sorted.slice(-3);
    const earlier = sorted.slice(0, -3);
    const avg = (xs: TestScore[]) => xs.reduce((s, x) => s + x.percent, 0) / xs.length;
    if (avg(earlier) - avg(recent) >= SCORE_DIP_POINTS) return "scoreDip";
  }
  return "none";
}
