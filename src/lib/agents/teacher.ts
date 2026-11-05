/**
 * Teaching Engine — teaches like a great teacher: finds WHY a student is stuck, fixes the foundation first, and moves
 * each chapter through learn → practice → prove → retain before calling it done.
 *
 *   rootCause()    a weak chapter is traced back through its prerequisites (src/config/prerequisites.ts) to the
 *                  deepest weak foundation. "Laws of Motion is weak because Motion in a Plane (vectors) is weak."
 *   stageOf()      where the student is with a chapter, from their own answers (concept_mastery):
 *                    learn    – fewer than LEARN_ATTEMPTS answers: read the NCERT chapter / lesson first
 *                    practice – accuracy-weighted strength below PRACTICE_BELOW: guided practice at the right level
 *                    prove    – close to mastery: a mastery check on fresh questions
 *                    retain   – mastered: spaced reviews keep it (1, 3, 7, 21 days, existing review queue)
 *   learningPath() the chain from the root to the target with each chapter's stage, ready to show and to plan from.
 * Deterministic, explainable, no LLM. It decides what to study, never marks.
 */
import { CHAPTER_PREREQS } from "@/config/prerequisites";

export const LEARN_ATTEMPTS = 3;
export const WEAK_BELOW = 0.5;
export const PRACTICE_BELOW = 0.6;
export const MASTERED_FROM = 0.75;
export const PROVE_ATTEMPTS = 8;
export const MAX_DEPTH = 4;

export type Stage = "learn" | "practice" | "prove" | "retain";

export interface ChapterState {
  mastery: number;
  attempts: number;
}

/** Chapter strength = concept mastery weighted by answers; attempts = answers in the chapter. */
export function chapterStates(rows: { chapterId: string; mastery: number; attempts: number }[]): Map<string, ChapterState> {
  const acc = new Map<string, { w: number; m: number }>();
  for (const r of rows) {
    if (r.attempts <= 0) continue;
    const a = acc.get(r.chapterId) ?? { w: 0, m: 0 };
    a.w += r.attempts;
    a.m += r.mastery * r.attempts;
    acc.set(r.chapterId, a);
  }
  return new Map([...acc].map(([id, a]) => [id, { mastery: a.m / a.w, attempts: a.w }]));
}

/** Below this strength with few answers, the basics are missing: read before practising. */
export const LEARN_BELOW = 0.25;

export function stageOf(s: ChapterState | undefined): Stage {
  if (!s || s.attempts < LEARN_ATTEMPTS) return "learn";
  if (s.mastery < LEARN_BELOW && s.attempts < PROVE_ATTEMPTS) return "learn";
  if (s.mastery < PRACTICE_BELOW) return "practice";
  if (s.mastery < MASTERED_FROM || s.attempts < PROVE_ATTEMPTS) return "prove";
  return "retain";
}

const isWeak = (s: ChapterState | undefined) => !!s && s.attempts >= LEARN_ATTEMPTS && s.mastery < WEAK_BELOW;

/**
 * The deepest weak prerequisite behind `target` (or null if its foundations are fine or untested), with the path from
 * that root up to the target. Ties: lower mastery first, then id.
 */
export function rootCause(target: string, states: Map<string, ChapterState>, prereqs: Record<string, string[]> = CHAPTER_PREREQS): { root: string; path: string[] } | null {
  let best: { root: string; path: string[]; depth: number; m: number } | null = null;
  const walk = (ch: string, path: string[], depth: number) => {
    if (depth > MAX_DEPTH) return;
    for (const p of prereqs[ch] ?? []) {
      if (path.includes(p)) continue;
      const next = [p, ...path];
      const s = states.get(p);
      if (isWeak(s)) {
        const m = s!.mastery;
        if (!best || depth > best.depth || (depth === best.depth && (m < best.m || (m === best.m && p < best.root)))) best = { root: p, path: next, depth, m };
      }
      walk(p, next, depth + 1);
    }
  };
  walk(target, [target], 1);
  const b = best as { root: string; path: string[] } | null;
  return b ? { root: b.root, path: b.path } : null;
}

export interface PathStep {
  chapterId: string;
  stage: Stage;
  mastery: number | null;
}

/** The learning path for a target chapter: root cause first (if any), then up to the target, each with its stage. */
export function learningPath(target: string, states: Map<string, ChapterState>, prereqs: Record<string, string[]> = CHAPTER_PREREQS): { steps: PathStep[]; root: string | null } {
  const rc = rootCause(target, states, prereqs);
  const chain = rc ? rc.path : [target];
  return {
    root: rc?.root ?? null,
    steps: chain.map((id) => ({ chapterId: id, stage: stageOf(states.get(id)), mastery: states.get(id)?.mastery ?? null })),
  };
}

/** Every chapter that `ch` depends on, directly or not (for checks and planning). */
export function foundationsOf(ch: string, prereqs: Record<string, string[]> = CHAPTER_PREREQS): Set<string> {
  const out = new Set<string>();
  const stack = [...(prereqs[ch] ?? [])];
  while (stack.length) {
    const p = stack.pop()!;
    if (out.has(p)) continue;
    out.add(p);
    stack.push(...(prereqs[p] ?? []));
  }
  return out;
}
