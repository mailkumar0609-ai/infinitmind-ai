import type { SubjectGroup } from "@/config/neetPattern";

/**
 * NCERT line-level memory model (pure; no I/O).
 *
 * Every student–line pair has a STABILITY S (days): the time until the chance of recalling the line falls to 90%.
 * Recall after t days: R = 0.9 ^ (t / S). The line is DUE when R reaches 0.9, i.e. S days after the last review.
 *  - first answer: S = 2 days if right, 0.5 if wrong;
 *  - right answer later: S grows by 1 + GROWTH × (1 − R) / 0.1, between 1.1× and 4× — reviewing exactly when due
 *    gives 2.5×, reviewing early gives little (spacing effect), remembering it late gives more;
 *  - wrong answer: S × 0.3 (at least 0.5 days), and mastery is lost.
 * MASTERED: S ≥ 21 days (the student will very likely still know it three weeks later) and recall still ≥ 80%.
 * FADING: was mastered, but recall has dropped below 80% without revision. PRACTISED: answered, not yet mastered.
 * Evidence comes from questions linked to the line (quick guesses under 15 s are ignored) and from line cards.
 * The constants are sensible starting values; scripts and memory_calibration() check them against real answers.
 */
export const MEMORY = {
  target: 0.9,
  firstRight: 2,
  firstWrong: 0.5,
  minStability: 0.5,
  maxStability: 365,
  growth: 1.5,
  minFactor: 1.1,
  maxFactor: 4,
  lapseFactor: 0.3,
  masteredStability: 21,
  fadeRecall: 0.8,
} as const;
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
  /** Days until recall falls to 90%; null = never reviewed. */
  stabilityDays: number | null;
  lastReviewAt: string | null;
  reps: number;
  lapses: number;
}

export const emptyLine = (): LineState => ({
  correctCount: 0,
  wrongCount: 0,
  firstCorrectAt: null,
  lastCorrectAt: null,
  lastWrongAt: null,
  masteredAt: null,
  stabilityDays: null,
  lastReviewAt: null,
  reps: 0,
  lapses: 0,
});

/** Chance (0–1) that the student still recalls the line now. 0 for a line never reviewed. */
export function recall(s: LineState | undefined, now: Date): number {
  if (!s || s.stabilityDays === null || !s.lastReviewAt) return 0;
  const t = Math.max(0, (now.getTime() - Date.parse(s.lastReviewAt)) / DAY);
  return Math.pow(MEMORY.target, t / s.stabilityDays);
}

/** When the line should be revised next (recall reaches 90%); null if never reviewed. */
export function dueAt(s: LineState | undefined): Date | null {
  if (!s || s.stabilityDays === null || !s.lastReviewAt) return null;
  return new Date(Date.parse(s.lastReviewAt) + s.stabilityDays * DAY);
}

export const isDue = (s: LineState | undefined, now: Date) => {
  const d = dueAt(s);
  return d === null || d.getTime() <= now.getTime();
};

const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));

export function applyLineEvent(prev: LineState | undefined, correct: boolean, at: Date): LineState {
  const s = { ...(prev ?? emptyLine()) };
  const iso = at.toISOString();
  if (s.stabilityDays === null || !s.lastReviewAt) {
    s.stabilityDays = correct ? MEMORY.firstRight : MEMORY.firstWrong;
  } else if (correct) {
    const r = recall(prev, at);
    const factor = clamp(1 + (MEMORY.growth * (1 - r)) / (1 - MEMORY.target), MEMORY.minFactor, MEMORY.maxFactor);
    s.stabilityDays = Math.min(MEMORY.maxStability, s.stabilityDays * factor);
  } else {
    s.stabilityDays = Math.max(MEMORY.minStability, s.stabilityDays * MEMORY.lapseFactor);
    s.lapses++;
  }
  s.reps++;
  s.lastReviewAt = iso;
  if (correct) {
    s.correctCount++;
    s.lastCorrectAt = iso;
    if (!s.firstCorrectAt) s.firstCorrectAt = iso;
    if (!s.masteredAt && s.stabilityDays >= MEMORY.masteredStability) s.masteredAt = iso;
  } else {
    s.wrongCount++;
    s.lastWrongAt = iso;
    s.firstCorrectAt = null;
    s.masteredAt = null;
  }
  return s;
}

/** A line_mastery row as stored (migration 0019 added the memory columns). */
export interface MasteryRow {
  line_id: string;
  correct_count: number;
  wrong_count: number;
  first_correct_at: string | null;
  last_correct_at: string | null;
  last_wrong_at: string | null;
  mastered_at: string | null;
  stability_days?: number | null;
  last_review_at?: string | null;
  reps?: number | null;
  lapses?: number | null;
}
export const MASTERY_COLUMNS =
  "line_id, correct_count, wrong_count, first_correct_at, last_correct_at, last_wrong_at, mastered_at, stability_days, last_review_at, reps, lapses";

/** Row → state. Rows saved before the memory model get a stability from their history. */
export function stateFromRow(r: MasteryRow): LineState {
  const answered = r.correct_count + r.wrong_count;
  const last = [r.last_correct_at, r.last_wrong_at].filter((x): x is string => !!x).sort().pop() ?? null;
  const legacyStability = answered === 0 ? null : r.mastered_at ? MEMORY.masteredStability : r.correct_count > 0 ? MEMORY.firstRight : MEMORY.firstWrong;
  return {
    correctCount: r.correct_count,
    wrongCount: r.wrong_count,
    firstCorrectAt: r.first_correct_at,
    lastCorrectAt: r.last_correct_at,
    lastWrongAt: r.last_wrong_at,
    masteredAt: r.mastered_at,
    stabilityDays: r.stability_days ?? legacyStability,
    lastReviewAt: r.last_review_at ?? last,
    reps: r.reps ?? answered,
    lapses: r.lapses ?? 0,
  };
}

export function lineStatus(s: LineState | undefined, now: Date): LineStatus {
  if (!s || s.reps + s.correctCount + s.wrongCount === 0) return "unseen";
  if (!s.masteredAt) return "practised";
  return recall(s, now) >= MEMORY.fadeRecall ? "mastered" : "fading";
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
export const LINE_FORECAST = { model: "line-mix-2-0.25-1-book0.05", targetYear: 2027 } as const;
export const READ_BUDGETS = [5, 10, 25] as const;
export type ReadBudget = (typeof READ_BUDGETS)[number];
export const DEFAULT_BUDGET: ReadBudget = 10;
/**
 * Honest track record per subject, from scripts/forecast/line_repeat_test.py [--subject physics|chemistry] on the
 * 2022-2026 papers (never used to tune): % of questions whose NCERT line was inside the top X% of that subject's
 * reading order, and the yearly range of % that hit a line asked in an earlier year (Oct 2026 run). Physics = the
 * learned setter model (scripts/forecast/setter_model.py); Chemistry = mix + book signal on the repaired text of
 * units 4 and 8 and the Exemplar text for p-Block (Oct 25 2026).
 */
export const READ_FIRST_BACKTEST: Record<SubjectGroup, Record<ReadBudget, number>> = {
  physics: { 5: 38, 10: 51, 25: 71 },
  chemistry: { 5: 25, 10: 39, 25: 58 },
  biology: { 5: 19, 10: 31, 25: 53 },
};
/**
 * How much reading reaches about 90%: share of 2022-2026 questions (those linked to an NCERT line) whose line was inside
 * the first 75% of each subject's reading order (line_repeat_test.py, model mix+book, budgets extended to 90%; Nov 3
 * 2026 run). Reading 75% in random order holds about 75%.
 */
export const READ_FOR_NINETY = { budget: 75, held: { physics: 92, chemistry: 91, biology: 91 } as Record<SubjectGroup, number> } as const;
export const REPEAT_LINE_SHARE_BY: Record<SubjectGroup, { low: number; high: number }> = {
  physics: { low: 43, high: 52 },
  chemistry: { low: 26, high: 47 },
  biology: { low: 35, high: 45 },
};
/**
 * Hot paragraphs track record (scripts/forecast/paragraph_plan.py, 2022-2026 papers, each built only from earlier
 * years): share of a paper's questions whose NCERT line was in a paragraph NEET had asked before, and how much of the
 * subject's NCERT those paragraphs are (Oct 25 2026 run).
 */
export const HOT_PARAGRAPH_BACKTEST: Record<SubjectGroup, { held: number; ncert: number }> = {
  physics: { held: 77, ncert: 45 },
  chemistry: { held: 71, ncert: 47 },
  biology: { held: 85, ncert: 60 },
};
/** NCERT paragraph (chunk) ids, e.g. bio11-ch17-s17.5-p1. */
export const CHUNK_ID_RE = /^(bio|phy|che)1[12]-(ch|x)\d{2}-s[\d.]{1,10}-p\d{1,3}$/;

/** The range over all subjects (shown on the repeat-lines pack). */
export const REPEAT_LINE_SHARE = {
  low: Math.min(...Object.values(REPEAT_LINE_SHARE_BY).map((r) => r.low)),
  high: Math.max(...Object.values(REPEAT_LINE_SHARE_BY).map((r) => r.high)),
};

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

/** New lines a student meets per day in the card deck (reviews that are due always come first). */
export const NEW_PER_DAY = 15;
const TIER_WEIGHT: Record<Tier, number> = { gold: 3, high: 2, core: 1, rest: 0.5 };

export interface QueueItem<T> {
  item: T;
  tier: Tier;
  state: LineState | undefined;
  /** Reading-order rank (lower first); null = not ranked. */
  rank: number | null;
}

/**
 * Today's card order. 1) Lines that are DUE (recall has fallen to 90% or below), most at risk first: tier weight ×
 * (1 − recall), then reading rank. 2) New lines, by tier then rank, at most `newLeft` of them. Lines reviewed but not
 * yet due are left out — revising them now would waste time (the spacing effect).
 */
export function reviewQueue<T>(items: QueueItem<T>[], now: Date, newLeft: number): (QueueItem<T> & { status: LineStatus })[] {
  const byRank = (a: QueueItem<T>, b: QueueItem<T>) => (a.rank ?? Infinity) - (b.rank ?? Infinity);
  const reviewed = items.filter((x) => x.state && x.state.reps + x.state.correctCount + x.state.wrongCount > 0);
  const fresh = items.filter((x) => !reviewed.includes(x));
  const due = reviewed
    .filter((x) => isDue(x.state, now))
    .map((x) => ({ x, need: TIER_WEIGHT[x.tier] * (1 - recall(x.state, now)) }))
    .sort((a, b) => b.need - a.need || byRank(a.x, b.x))
    .map(({ x }) => x);
  const news = fresh.sort((a, b) => TIER_WEIGHT[b.tier] - TIER_WEIGHT[a.tier] || byRank(a, b)).slice(0, Math.max(0, newLeft));
  return [...due, ...news].map((x) => ({ ...x, status: lineStatus(x.state, now) }));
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
