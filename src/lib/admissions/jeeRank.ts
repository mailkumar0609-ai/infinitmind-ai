/** JEE Main percentile or marks → a range of common ranks (pure). Estimates, always a range (numbers: src/config/jeeRank.ts). */
import { JEE_MAIN_RESULTS, JEE_MARKS_ANCHORS } from "@/config/jeeRank";

export interface RankRange {
  best: number;
  mid: number;
  worst: number;
}

/** Real count ÷ formula count at the General cut-off, per year (0.96, 0.96, 1.02). */
const RATIOS = JEE_MAIN_RESULTS.map((r) => r.atOrAbove / (((100 - r.cutoff) / 100) * r.candidates));
const LOW = Math.min(...RATIOS);
const HIGH = Math.max(...RATIOS);

/** The share of last year's candidates above this percentile, widened by how far that formula was off in the last three years. */
export function rankFromPercentile(p: number): RankRange | null {
  if (!(p >= 0 && p <= 100)) return null;
  const plain = ((100 - p) / 100) * JEE_MAIN_RESULTS[0].candidates;
  const at = (x: number) => Math.max(1, Math.round(x));
  return { best: at(plain * LOW), mid: at((plain * (LOW + HIGH)) / 2), worst: at(plain * HIGH) };
}

/** Lowest marks with a figure for every shift; under it no range is given. */
export const JEE_MARKS_MIN = JEE_MARKS_ANCHORS[JEE_MARKS_ANCHORS.length - 1][2];

/** Percentile for these marks if the paper is as tough (col 1) or as easy (col 2) as the extremes of last year; straight lines between points. */
function percentileAt(marks: number, col: 1 | 2): number {
  if (marks >= JEE_MARKS_ANCHORS[0][col]) return 100;
  const i = JEE_MARKS_ANCHORS.findIndex((a) => marks >= a[col]);
  const [hi, lo] = [JEE_MARKS_ANCHORS[i - 1], JEE_MARKS_ANCHORS[i]];
  return lo[0] + ((marks - lo[col]) / (hi[col] - lo[col])) * (hi[0] - lo[0]);
}

/** low = the paper was easy (others scored more too), high = the paper was tough. Null: not marks of a full paper, or too low for a figure. */
export function percentileFromMarks(marks: number): { low: number; high: number } | null {
  if (!(marks >= JEE_MARKS_MIN && marks <= 300)) return null;
  return { low: percentileAt(marks, 2), high: percentileAt(marks, 1) };
}

/** The middle rank is the geometric mean: halfway in terms of "times better / times worse". */
export function rankFromMarks(low: number, high = low): (RankRange & { pLow: number; pHigh: number }) | null {
  const [a, b] = [percentileFromMarks(low), percentileFromMarks(Math.min(300, high))];
  if (!a || !b) return null;
  const best = rankFromPercentile(b.high)!.best;
  const worst = rankFromPercentile(a.low)!.worst;
  return { best, worst, mid: Math.round(Math.sqrt(best * worst)), pLow: a.low, pHigh: b.high };
}

/** 98.3 rather than 98.26, and never 100 for less than 100. */
export const showPercentile = (p: number) => (p === 100 ? "100" : p >= 99 ? (Math.floor(p * 100) / 100).toFixed(2) : (Math.floor(p * 10) / 10).toFixed(1));
