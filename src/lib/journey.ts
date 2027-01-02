import { BOSS_FROM_YEAR, BOSS_LEVEL, JOURNEY_LEVELS, ROUND_SIZE, STAR_SHARES, type JourneyLevel } from "@/config/journey";

/** Chapter journey rules (pure): which questions a round gets, stars, what is open, what comes next. */

export interface JourneyQuestion {
  id: string;
  style: string;
  /** typed number instead of options */
  numeric: boolean;
  /** 0 easy to 1 hard; an estimate (see agents/difficulty.ts) */
  difficulty?: number | null;
}

const yearOf = (id: string): number | null => (/^\d{4}_/.test(id) ? Number(id.slice(0, 4)) : null);
const EASY = new Set(["direct", "other"]);

/** Small steady hash, so the same seed always gives the same round. */
function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  h ^= h >>> 15;
  return Math.imul(h, 2246822519) >>> 0;
}

/** True when a question suits the level: 1 = easy, 2 = medium, 3 = hard, boss = newer papers. */
export function suits(q: JourneyQuestion, level: JourneyLevel): boolean {
  if (level === BOSS_LEVEL) return (yearOf(q.id) ?? 0) >= BOSS_FROM_YEAR;
  // a rated question goes by its difficulty (0 to 1); one without a rating by its format
  if (q.difficulty != null) return level === 1 ? q.difficulty <= 0.3 : level === 3 ? q.difficulty >= 0.6 : q.difficulty > 0.2 && q.difficulty < 0.8;
  if (level === 1) return EASY.has(q.style) && !q.numeric;
  if (level === 3) return q.numeric || !EASY.has(q.style);
  return true;
}

/** Unseen questions first, then those that suit the level, then a steady shuffle. */
export function pickRound(pool: JourneyQuestion[], level: JourneyLevel, seen: Set<string>, seed: string): string[] {
  return pool
    .map((q) => ({ id: q.id, rank: (seen.has(q.id) ? 2 : 0) + (suits(q, level) ? 0 : 1), h: hash(`${seed}:${q.id}`) }))
    .sort((a, b) => a.rank - b.rank || a.h - b.h || a.id.localeCompare(b.id))
    .slice(0, ROUND_SIZE[level])
    .map((q) => q.id);
}

export type Stars = Partial<Record<JourneyLevel, number>>;

export const starsFor = (right: number, questions: number): number => (questions > 0 ? STAR_SHARES.filter((s) => right / questions >= s - 1e-9).length : 0);

/** Best stars per chapter and level. */
export function bestStars(rounds: { chapterId: string; level: number; right: number; questions: number }[]): Map<string, Stars> {
  const out = new Map<string, Stars>();
  for (const r of rounds) {
    const s = out.get(r.chapterId) ?? {};
    const level = r.level as JourneyLevel;
    s[level] = Math.max(s[level] ?? 0, starsFor(r.right, r.questions));
    out.set(r.chapterId, s);
  }
  return out;
}

export const beaten = (s: Stars | undefined): boolean => (s?.[BOSS_LEVEL] ?? 0) > 0;

/** Level 1 and the boss are always open (a student who knows the chapter can go straight to the boss); others need one star before. */
export function isOpen(s: Stars | undefined, level: JourneyLevel): boolean {
  if (level === 1 || level === BOSS_LEVEL || beaten(s)) return true;
  return (s?.[(level - 1) as JourneyLevel] ?? 0) > 0;
}

/** The next level to play; null once the boss is beaten. */
export const nextLevel = (s: Stars | undefined): JourneyLevel | null => (beaten(s) ? null : (JOURNEY_LEVELS.find((l) => !s?.[l]) ?? BOSS_LEVEL));

/**
 * The chapter to go on with: the one played last if not finished, else the weakest unfinished one, else the unfinished
 * chapter with the most official questions.
 */
export function nextChapter(chapters: { id: string; available: number }[], stars: Map<string, Stars>, lastPlayed: string | null, weak: string[]): string | null {
  const open = new Map(chapters.filter((c) => !beaten(stars.get(c.id))).map((c) => [c.id, c]));
  if (lastPlayed && open.has(lastPlayed)) return lastPlayed;
  const w = weak.find((id) => open.has(id));
  if (w) return w;
  return [...open.values()].sort((a, b) => b.available - a.available || a.id.localeCompare(b.id))[0]?.id ?? null;
}
