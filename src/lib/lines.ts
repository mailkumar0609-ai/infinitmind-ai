/**
 * NCERT line-level mastery (pure; no I/O).
 *
 * A line is MASTERED after two real correct answers on it at least MASTERY_GAP_DAYS apart (spaced recall, not luck).
 * A wrong answer resets the streak and removes mastery. A mastered line not answered correctly for FADE_DAYS is
 * FADING (still counted, but shown as needing revision). Evidence comes from questions linked to the line
 * (quick guesses under 15 s are ignored) and from line cards.
 */
export const MASTERY_GAP_DAYS = 3;
export const FADE_DAYS = 30;
const DAY = 86_400_000;

export type Tier = "gold" | "high" | "core" | "rest";
export const TIERS: Tier[] = ["gold", "high", "core", "rest"];
export type LineStatus = "unseen" | "practised" | "mastered" | "fading";

export interface LineState {
  correctCount: number;
  wrongCount: number;
  firstCorrectAt: string | null;
  lastCorrectAt: string | null;
  lastWrongAt: string | null;
  masteredAt: string | null;
}

export const emptyLine = (): LineState => ({
  correctCount: 0,
  wrongCount: 0,
  firstCorrectAt: null,
  lastCorrectAt: null,
  lastWrongAt: null,
  masteredAt: null,
});

export function applyLineEvent(prev: LineState | undefined, correct: boolean, at: Date): LineState {
  const s = { ...(prev ?? emptyLine()) };
  const iso = at.toISOString();
  if (correct) {
    s.correctCount++;
    s.lastCorrectAt = iso;
    if (!s.firstCorrectAt) s.firstCorrectAt = iso;
    else if (!s.masteredAt && at.getTime() - Date.parse(s.firstCorrectAt) >= MASTERY_GAP_DAYS * DAY) s.masteredAt = iso;
  } else {
    s.wrongCount++;
    s.lastWrongAt = iso;
    s.firstCorrectAt = null;
    s.masteredAt = null;
  }
  return s;
}

export function lineStatus(s: LineState | undefined, now: Date): LineStatus {
  if (!s || s.correctCount + s.wrongCount === 0) return "unseen";
  if (!s.masteredAt) return "practised";
  return s.lastCorrectAt && now.getTime() - Date.parse(s.lastCorrectAt) > FADE_DAYS * DAY ? "fading" : "mastered";
}

export interface CoverageRow {
  chapter_id: string;
  tier: Tier;
  total: number;
  practised: number;
  mastered: number;
  fading: number;
}

export interface TierCoverage {
  tier: Tier;
  total: number;
  practised: number;
  mastered: number;
  fading: number;
  /** mastered (not fading) / total */
  share: number;
}

export function coverageByTier(rows: CoverageRow[]): TierCoverage[] {
  return TIERS.map((tier) => {
    const r = rows.filter((x) => x.tier === tier);
    const sum = (k: keyof Pick<CoverageRow, "total" | "practised" | "mastered" | "fading">) => r.reduce((a, x) => a + x[k], 0);
    const total = sum("total");
    return { tier, total, practised: sum("practised"), mastered: sum("mastered"), fading: sum("fading"), share: total ? sum("mastered") / total : 0 };
  });
}

/** High-yield coverage: gold + high lines mastered, out of all gold + high lines. */
export function highYieldShare(t: TierCoverage[]): number {
  const g = t.filter((x) => x.tier === "gold" || x.tier === "high");
  const total = g.reduce((a, x) => a + x.total, 0);
  return total ? g.reduce((a, x) => a + x.mastered, 0) / total : 0;
}

export interface ChapterCoverage {
  chapterId: string;
  highYieldTotal: number;
  highYieldMastered: number;
  allTotal: number;
  allMastered: number;
  fading: number;
}

export function coverageByChapter(rows: CoverageRow[]): ChapterCoverage[] {
  const by = new Map<string, ChapterCoverage>();
  for (const r of rows) {
    const c = by.get(r.chapter_id) ?? { chapterId: r.chapter_id, highYieldTotal: 0, highYieldMastered: 0, allTotal: 0, allMastered: 0, fading: 0 };
    c.allTotal += r.total;
    c.allMastered += r.mastered;
    c.fading += r.fading;
    if (r.tier === "gold" || r.tier === "high") {
      c.highYieldTotal += r.total;
      c.highYieldMastered += r.mastered;
    }
    by.set(r.chapter_id, c);
  }
  return [...by.values()];
}

/**
 * NCERT reading order (table line_forecasts, from scripts/forecast/line_forecast.py). Change here when a new model is
 * loaded. These are high-probability lines to read first, not predicted questions.
 */
export const LINE_FORECAST = { model: "line-mix-v1", targetYear: 2027 } as const;
export const READ_BUDGETS = [5, 10, 25] as const;
export type ReadBudget = (typeof READ_BUDGETS)[number];
export const DEFAULT_BUDGET: ReadBudget = 10;
/**
 * Honest track record, from scripts/forecast/line_repeat_test.py on the 2022-2026 papers (never used to tune):
 * % of questions whose NCERT line was inside the top X% of the reading order, and % that hit a line asked before.
 */
export const READ_FIRST_BACKTEST: Record<ReadBudget, number> = { 5: 21, 10: 30, 25: 52 };
export const REPEAT_LINE_SHARE = { low: 35, high: 45 };

export function parseBudget(v: unknown): ReadBudget {
  const n = Number(Array.isArray(v) ? v[0] : v);
  return (READ_BUDGETS as readonly number[]).includes(n) ? (n as ReadBudget) : DEFAULT_BUDGET;
}

/** Book order of two lines: chunk ids sort with their section numbers as numbers (8.5.4 before 8.5.10). */
export function bookOrder(a: { chunkId: string; seq: number }, b: { chunkId: string; seq: number }): number {
  return a.chunkId.localeCompare(b.chunkId, undefined, { numeric: true }) || a.seq - b.seq;
}

/** Repeat-lines pack order: mastered lines leave the pack; fading, then practised, then unseen; then reading rank. */
export function repeatPackOrder<T extends { status: LineStatus; rank: number | null }>(items: T[]): T[] {
  const need = { fading: 0, practised: 1, unseen: 2, mastered: 3 };
  return items
    .filter((x) => x.status !== "mastered")
    .sort((a, b) => need[a.status] - need[b.status] || (a.rank ?? Infinity) - (b.rank ?? Infinity));
}

/** How much a line needs work: gold before high before core; fading and wrong lines before unseen ones. */
export function linePriority(tier: Tier, status: LineStatus): number {
  const tierWeight = { gold: 3, high: 2, core: 1, rest: 0 }[tier];
  const need = { fading: 1, practised: 0.9, unseen: 0.7, mastered: 0 }[status];
  return tierWeight * need;
}

/** Card answers: case, spaces, hyphens and a final plural "s" do not matter; one typo allowed in long words. */
export function answerMatches(given: string, expected: string): boolean {
  const norm = (s: string) => s.toLowerCase().replace(/[\s\-‐–_.,;:'"()]/g, "").replace(/(es|s)$/, "");
  const a = norm(given);
  const b = norm(expected);
  if (!a) return false;
  if (a === b) return true;
  if (b.length < 6 || Math.abs(a.length - b.length) > 1) return false;
  // edit distance ≤ 1
  let i = 0;
  let j = 0;
  let edits = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) {
      i++;
      j++;
      continue;
    }
    if (++edits > 1) return false;
    if (a.length > b.length) i++;
    else if (a.length < b.length) j++;
    else {
      i++;
      j++;
    }
  }
  return edits + (a.length - i) + (b.length - j) <= 1;
}
