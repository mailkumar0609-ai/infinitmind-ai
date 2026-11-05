/**
 * Misconception agent: finds the slip a student keeps making from WHICH wrong options they pick (each wrong option is
 * tagged with the slip it catches: option_misconceptions), and plans a 3-question fix set on exactly that slip.
 * Deterministic; a "likely" pattern, never a diagnosis. Never changes marks.
 */
import type { Misconception } from "@/lib/misconception";

export const MIN_REPEATS = 3;
export const FIX_SIZE = 3;

/** The student's most repeated slip in recent wrong answers, if it repeats at least MIN_REPEATS times. */
export function topMisconception(slips: Misconception[]): { slip: Misconception; count: number } | null {
  const n = new Map<Misconception, number>();
  for (const s of slips) n.set(s, (n.get(s) ?? 0) + 1);
  const best = [...n].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0];
  return best && best[1] >= MIN_REPEATS ? { slip: best[0], count: best[1] } : null;
}

/** Up to FIX_SIZE unseen questions that have a distractor for this slip, preferring different chapters. */
export function fixSet(candidates: { id: string; chapterId: string }[], seen: Set<string>, exclude: Set<string>): string[] {
  const out: string[] = [];
  const chapters = new Set<string>();
  const fresh = candidates.filter((c) => !seen.has(c.id) && !exclude.has(c.id));
  for (const pass of [true, false]) {
    for (const c of fresh) {
      if (out.length >= FIX_SIZE) return out;
      if (out.includes(c.id) || (pass && chapters.has(c.chapterId))) continue;
      out.push(c.id);
      chapters.add(c.chapterId);
    }
  }
  return out;
}
