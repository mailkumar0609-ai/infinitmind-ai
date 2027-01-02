import type { ExamId, JeeGoal } from "@/config/neetPattern";

/** The chapter journey: three short levels and a boss round per chapter. All numbers in one place. */
export const BOSS_LEVEL = 4;
export const JOURNEY_LEVELS = [1, 2, 3, BOSS_LEVEL] as const;
export type JourneyLevel = (typeof JOURNEY_LEVELS)[number];

export const ROUND_SIZE: Record<JourneyLevel, number> = { 1: 5, 2: 5, 3: 5, 4: 10 };
/** Fewer questions than this and the round is not offered. */
export const MIN_ROUND = 5;
/** Share of right answers for 1, 2 and 3 stars. One star passes the level. */
export const STAR_SHARES = [0.6, 0.8, 1] as const;
/** A round stays open this long (no clock is shown). */
export const ROUND_MINUTES = 120;
export const MAX_ROUNDS_PER_DAY = 60;
/** Questions of these papers stay out of the journey, so full mocks keep unseen ones. */
export const JOURNEY_NEWEST_YEAR: Record<ExamId, number> = { neet: 2024, "jee-main": 2025 };
export const JOURNEY_NEWEST_ADVANCED = 2022;
/** The boss round prefers papers from this year on. */
export const BOSS_FROM_YEAR = 2018;
/** What the two answer buttons store in responses.confidence. */
export const SURE = 0.9;
export const UNSURE = 0.4;

/** Which bank a JEE round uses: one exam per round, so the JEE Main and JEE Advanced estimates stay separate. */
export function roundBank(exam: ExamId, goal: JeeGoal, level: JourneyLevel, counts: { main: number; advanced: number }): ExamId | "jee-advanced" {
  if (exam === "neet") return "neet";
  const wantAdvanced = level === BOSS_LEVEL && goal === "advanced";
  const enough = level === BOSS_LEVEL ? ROUND_SIZE[BOSS_LEVEL] : 3 * ROUND_SIZE[1];
  const [first, second] = wantAdvanced ? (["advanced", "main"] as const) : (["main", "advanced"] as const);
  const pick = counts[first] >= enough || counts[first] >= counts[second] ? first : second;
  return pick === "main" ? "jee-main" : "jee-advanced";
}
