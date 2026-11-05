/**
 * Weekly Review agent — every week, tells the student what moved and what changes next week.
 *
 * Compares this week with the previous one: missions done, questions answered, accuracy, and the predicted score
 * (snapshot saved each Sunday by the weekly job; current value from the predictor). Picks the concepts that improved
 * most (Coach mastery changes). Deterministic, no LLM. Never claims a score: it reports the student's own numbers.
 */
export interface WeekStats {
  missionsDone: number;
  questions: number;
  correct: number;
}

export interface ReviewInput {
  thisWeek: WeekStats;
  lastWeek: WeekStats | null;
  projectedNow: number | null;
  projectedLastWeek: number | null;
  /** Mastery changes this week (from Coach reports): concept name, before and after (0..1). */
  changes: { name: string; before: number; after: number }[];
  /** Subject group the Goal Agent focuses on next week, if any. */
  focusNext: "physics" | "chemistry" | "biology" | null;
}

export type WeekVerdict = "great" | "steady" | "slow" | "restart";

export interface WeeklyReview {
  verdict: WeekVerdict;
  missionsDone: number;
  questions: number;
  accuracy: number | null;
  accuracyChange: number | null;
  scoreChange: number | null;
  improved: { name: string; gain: number }[];
  lines: { key: string; vars?: Record<string, string | number> }[];
}

const acc = (w: WeekStats | null) => (w && w.questions > 0 ? w.correct / w.questions : null);

export function reviewWeek(x: ReviewInput): WeeklyReview {
  const a = acc(x.thisWeek);
  const b = acc(x.lastWeek);
  const accuracyChange = a !== null && b !== null ? Math.round(100 * (a - b)) : null;
  const scoreChange = x.projectedNow !== null && x.projectedLastWeek !== null ? x.projectedNow - x.projectedLastWeek : null;
  const improved = x.changes
    .map((c) => ({ name: c.name, gain: Math.round(100 * (c.after - c.before)) }))
    .filter((c) => c.gain >= 5)
    .sort((p, q) => q.gain - p.gain || p.name.localeCompare(q.name))
    .slice(0, 3);
  const d = x.thisWeek.missionsDone;
  const verdict: WeekVerdict = d === 0 ? "restart" : d >= 5 && (scoreChange ?? 0) >= 0 ? "great" : d >= 3 ? "steady" : "slow";

  const lines: WeeklyReview["lines"] = [{ key: `wr_${verdict}`, vars: { d } }];
  if (scoreChange !== null && scoreChange !== 0) lines.push({ key: scoreChange > 0 ? "wrScoreUp" : "wrScoreDown", vars: { n: Math.abs(scoreChange) } });
  if (accuracyChange !== null && Math.abs(accuracyChange) >= 3) lines.push({ key: accuracyChange > 0 ? "wrAccUp" : "wrAccDown", vars: { n: Math.abs(accuracyChange) } });
  if (improved.length) lines.push({ key: "wrImproved", vars: { list: improved.map((i) => `${i.name} (+${i.gain}%)`).join(", ") } });
  if (x.focusNext) lines.push({ key: `wrFocus_${x.focusNext}` });
  return {
    verdict,
    missionsDone: d,
    questions: x.thisWeek.questions,
    accuracy: a === null ? null : Math.round(100 * a),
    accuracyChange,
    scoreChange,
    improved,
    lines,
  };
}
