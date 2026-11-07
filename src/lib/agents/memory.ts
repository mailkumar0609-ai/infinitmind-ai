/**
 * Memory agent: every day, the facts this student is closest to forgetting come back as a few questions in the
 * mission ("memory checks"). Pure and deterministic.
 *
 *   which facts  NCERT lines the student has already practised (they answered a question on it) whose predicted recall
 *                now is below the 90% target (recall = 0.9^(days since review / stability), src/lib/lines.ts);
 *                most important first: NEET weight of the line (tier) × how much has been forgotten (1 − recall)
 *   which question  an approved question linked to that line (question_lines), one the student has not answered
 *                before if there is one; one question per line, never one already in today's mission
 *   how many     a share of the mission (config/memory.ts), more in the last weeks before NEET, one on light days
 * The answers update the memory model as any answer does (stability grows on a right answer, shrinks on a wrong
 * one), so each fact comes back later and later as it sticks.
 */
import { MEMORY_CHECKS as M } from "@/config/memory";
import { recall, type LineState, type Tier } from "@/lib/lines";

const TIER_WEIGHT: Record<Tier, number> = { gold: 3, high: 2, core: 1, rest: M.restWeight };

export interface MemoryPick {
  questionId: string;
  lineId: string;
  /** predicted recall when picked (0–1) */
  recall: number;
}

export function memoryCount(missionSize: number, opts: { light?: boolean; daysToExam?: number | null }): number {
  if (missionSize <= 0) return 0;
  if (opts.light || missionSize <= 10) return Math.min(M.light, missionSize);
  const season = opts.daysToExam !== null && opts.daysToExam !== undefined && opts.daysToExam <= M.examSeasonDays;
  const n = Math.round(missionSize * (season ? M.examSeasonShare : M.share));
  return Math.max(M.min, Math.min(season ? M.examSeasonMax : M.max, n));
}

export function memoryPicks(input: {
  now: Date;
  count: number;
  /** the student's line states (line_mastery) */
  lines: Map<string, LineState>;
  /** question → its NCERT lines (approved questions only) */
  questionLines: Map<string, { lineId: string; tier: Tier }[]>;
  /** questions the student has answered before */
  seen: Set<string>;
  /** questions already in today's mission */
  inMission: Set<string>;
}): MemoryPick[] {
  if (input.count <= 0) return [];
  const tierOf = new Map<string, Tier>();
  const questionsOf = new Map<string, string[]>();
  for (const [q, ls] of input.questionLines)
    for (const l of ls) {
      tierOf.set(l.lineId, l.tier);
      questionsOf.set(l.lineId, [...(questionsOf.get(l.lineId) ?? []), q]);
    }
  const due = [...input.lines.entries()]
    .filter(([, s]) => s.reps > 0 && s.lastReviewAt)
    .map(([lineId, s]) => ({ lineId, r: recall(s, input.now) }))
    .filter((x) => x.r < 0.9 && questionsOf.has(x.lineId))
    .map((x) => ({ ...x, priority: TIER_WEIGHT[tierOf.get(x.lineId) ?? "rest"] * (1 - x.r) }))
    .sort((a, b) => b.priority - a.priority || a.r - b.r || a.lineId.localeCompare(b.lineId));
  const used = new Set(input.inMission);
  const out: MemoryPick[] = [];
  for (const d of due) {
    if (out.length >= input.count) break;
    const qs = (questionsOf.get(d.lineId) ?? []).filter((q) => !used.has(q)).sort();
    const q = qs.find((x) => !input.seen.has(x)) ?? qs[0];
    if (!q) continue;
    used.add(q);
    out.push({ questionId: q, lineId: d.lineId, recall: Math.round(d.r * 100) / 100 });
  }
  return out;
}

/**
 * Puts the memory checks into the mission without changing its size: they replace the last questions that are not
 * protected (review items, misconception and re-check questions stay).
 */
export function withMemoryChecks(ids: string[], picks: string[], protect: Set<string>): string[] {
  const add = picks.filter((p) => !ids.includes(p));
  if (!add.length) return ids;
  const out = [...ids];
  let toRemove = add.length;
  for (let i = out.length - 1; i >= 0 && toRemove > 0; i--) {
    if (protect.has(out[i])) continue;
    out.splice(i, 1);
    toRemove--;
  }
  return [...out, ...add.slice(0, add.length - toRemove)];
}
