/**
 * Goal Agent — turns the student's target NEET score into a strategy, and re-plans after every test.
 *
 * Loop (runs inside the daily mission job, src/lib/agent/missions.ts, and on the Today page):
 *   observe → target score, exam date, the score prediction (predictor.ts: low/high from the student's own answers),
 *             and where the marks are lost (prediction gains per chapter)
 *   decide  → planToGoal(): status (on track / behind / stretch), marks needed per week, which subject gets more
 *             focus, how big each daily mission is, how often a full mock comes
 *   act     → the Study Agent (studyAgent.ts) ranks concepts with these subject weights and uses this size and mock gap
 *   learn   → the next submitted test changes the prediction, so tomorrow's plan changes with it
 *
 * Deterministic and explainable (no LLM; CLAUDE.md rules 2 and 9). It never promises a score: it says what the
 * student's own answers predict and how far that is from the goal.
 */
import type { SubjectGroup } from "@/config/neetPattern";

export type GoalStatus = "no_goal" | "no_data" | "ahead" | "on_track" | "behind" | "stretch";

/** Realistic gain per week for a student who studies daily (marks out of 720); above it the goal is a stretch. */
export const REALISTIC_GAIN_PER_WEEK = 15;
export const NORMAL_MISSION = 20;
export const PUSH_MISSION = 25;
export const NORMAL_MOCK_DAYS = 7;
export const BEHIND_MOCK_DAYS = 5;
export const FINAL_STRETCH_DAYS = 60;
export const FINAL_MOCK_DAYS = 4;
export const MIN_WEIGHT = 0.5;
export const MAX_WEIGHT = 2;

export interface GoalInput {
  target: number | null;
  /** From predictPaper(); null until the student has answered enough questions. */
  prediction: { low: number; high: number; max: number } | null;
  /** Marks the student loses per chapter (predictor gains). */
  gains: { chapterId: string; marks: number }[];
  daysToExam: number;
  dailyHours: number | null;
  /** Experiment overrides (src/config/experiments.ts) for a student who is behind. */
  behindMissionSize?: number;
  behindMockDays?: number;
}

export interface GoalReason {
  key: string;
  vars?: Record<string, string | number>;
}

export interface GoalPlan {
  status: GoalStatus;
  target: number | null;
  projected: number | null;
  gap: number | null;
  weeksLeft: number;
  perWeek: number | null;
  /** A target this student can reach at the realistic pace, shown when the goal is a stretch. */
  reachable: number | null;
  /** Multiplier on each subject's concept priority; mean 1 when marks are lost evenly. */
  subjectWeight: Record<SubjectGroup, number>;
  focusSubject: SubjectGroup | null;
  missionSize: number;
  mockEveryDays: number;
  /** "revise" in the last FINAL_STRETCH_DAYS: only studied concepts, more old mistakes, frequent mocks. */
  phase: "learn" | "revise";
  reasons: GoalReason[];
}

const GROUP_OF_PREFIX: Record<string, SubjectGroup> = { phy: "physics", che: "chemistry", bio: "biology" };
export const groupOfChapter = (chapterId: string): SubjectGroup | null => GROUP_OF_PREFIX[chapterId.slice(0, 3)] ?? null;

const EVEN: Record<SubjectGroup, number> = { physics: 1, chemistry: 1, biology: 1 };
const clamp = (x: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, x));

/** Subject weights from where marks are lost: a subject losing its fair share (1/3) gets weight 1. */
export function subjectWeights(gains: GoalInput["gains"]): Record<SubjectGroup, number> {
  const lost: Record<SubjectGroup, number> = { physics: 0, chemistry: 0, biology: 0 };
  for (const g of gains) {
    const s = groupOfChapter(g.chapterId);
    if (s && g.marks > 0) lost[s] += g.marks;
  }
  const total = lost.physics + lost.chemistry + lost.biology;
  if (total <= 0) return { ...EVEN };
  const w = {} as Record<SubjectGroup, number>;
  for (const s of Object.keys(lost) as SubjectGroup[]) w[s] = Number(clamp((3 * lost[s]) / total, MIN_WEIGHT, MAX_WEIGHT).toFixed(2));
  return w;
}

/**
 * A target for a student who has not set one: what their own answers make reachable at the realistic pace
 * (REALISTIC_GAIN_PER_WEEK), rounded down to 10. Null without a prediction.
 */
export function suggestTarget(prediction: GoalInput["prediction"], daysToExam: number): number | null {
  if (!prediction) return null;
  const projected = Math.round((prediction.low + prediction.high) / 2);
  const weeks = Math.max(1, Math.round(daysToExam / 7));
  const reachable = Math.min(prediction.max, projected + REALISTIC_GAIN_PER_WEEK * weeks);
  return Math.max(projected, Math.floor(reachable / 10) * 10);
}

export function planToGoal(x: GoalInput): GoalPlan {
  const weeksLeft = Math.max(1, Math.round(x.daysToExam / 7));
  const finalStretch = x.daysToExam <= FINAL_STRETCH_DAYS;
  const subjectWeight = subjectWeights(x.gains);
  const top = (Object.entries(subjectWeight) as [SubjectGroup, number][]).sort((a, b) => b[1] - a[1])[0];
  const focusSubject = top && top[1] > 1.15 ? top[0] : null;
  const reasons: GoalReason[] = [];
  const base = {
    target: x.target,
    weeksLeft,
    subjectWeight,
    focusSubject,
    missionSize: NORMAL_MISSION,
    mockEveryDays: finalStretch ? FINAL_MOCK_DAYS : NORMAL_MOCK_DAYS,
    phase: (finalStretch ? "revise" : "learn") as GoalPlan["phase"],
  };
  if (finalStretch) reasons.push({ key: "gsFinalStretch", vars: { d: x.daysToExam } });
  if (focusSubject) reasons.push({ key: `gsFocus_${focusSubject}` });

  if (x.target === null) return { ...base, status: "no_goal", projected: null, gap: null, perWeek: null, reachable: null, reasons };
  if (!x.prediction) return { ...base, status: "no_data", projected: null, gap: null, perWeek: null, reachable: null, reasons };

  const projected = Math.round((x.prediction.low + x.prediction.high) / 2);
  const gap = x.target - projected;
  const perWeek = Math.max(0, Math.ceil(gap / weeksLeft));
  const reachable = Math.min(x.prediction.max, projected + REALISTIC_GAIN_PER_WEEK * weeksLeft);
  const canPush = x.dailyHours === null || x.dailyHours >= 3;

  if (gap <= 0) {
    reasons.unshift({ key: "gsAhead", vars: { p: projected, t: x.target } });
    return { ...base, status: "ahead", projected, gap, perWeek: 0, reachable, reasons };
  }
  if (x.target <= x.prediction.high) {
    reasons.unshift({ key: "gsOnTrack", vars: { p: projected, t: x.target } });
    return { ...base, status: "on_track", projected, gap, perWeek, reachable, reasons };
  }
  const stretch = perWeek > REALISTIC_GAIN_PER_WEEK;
  reasons.unshift({ key: stretch ? "gsStretch" : "gsBehind", vars: { p: projected, t: x.target, w: perWeek, r: reachable } });
  return {
    ...base,
    status: stretch ? "stretch" : "behind",
    projected,
    gap,
    perWeek,
    reachable,
    missionSize: canPush ? (x.behindMissionSize ?? PUSH_MISSION) : NORMAL_MISSION,
    mockEveryDays: finalStretch ? FINAL_MOCK_DAYS : (x.behindMockDays ?? BEHIND_MOCK_DAYS),
    reasons,
  };
}

export type CheckpointState = "met" | "missed" | "next" | "future" | "exam";

export interface Checkpoint {
  date: string;
  score: number;
  state: CheckpointState;
  /** For a passed checkpoint: the predicted score the student had on that date (null if no record). */
  had: number | null;
}

/** One day's predicted score, logged by the daily mission job (agent_events goal/plan). */
export interface DayScore {
  date: string;
  projected: number;
  target: number;
}

export interface Roadmap {
  /** Where this plan started: the first day with the current target, or today. */
  start: { date: string; score: number };
  /**
   * About monthly, the last one is the exam. Dates are fixed from the start; passed ones are judged against the
   * original line (met / missed); the ones ahead are re-drawn every day from today's prediction to the target.
   */
  checkpoints: Checkpoint[];
  /** Today's prediction against the original plan line: positive = ahead, negative = behind. */
  vsLine: number;
  /** Change since the last logged day before today (null without one). */
  change: { from: number; date: string; delta: number } | null;
  /** Marks the student can still win per subject (chapters below the target accuracy). */
  bySubject: { subject: SubjectGroup; marks: number }[];
  /** The chapters worth the most marks for this student, biggest first. */
  topChapters: { chapterId: string; marks: number }[];
  /** First day of the revision phase (the track's revision days before the exam), null if it has started. */
  reviseFrom: string | null;
}

const ROADMAP_STEPS = 6;
const TOP_CHAPTERS = 5;
/** India calendar day of an instant (YYYY-MM-DD). */
export const indiaDay = (d: Date) => new Date(d.getTime() + 330 * 60_000).toISOString().slice(0, 10);
const dayNo = (iso: string) => Math.round(Date.parse(`${iso}T00:00:00Z`) / 86_400_000);
const dayIso = (n: number) => new Date(n * 86_400_000).toISOString().slice(0, 10);

/**
 * The concrete plan behind a goal, updated every day from the student's own results.
 *   start        the first logged day with the current target (a new target starts a new plan)
 *   checkpoints  dates fixed from the start; passed ones met/missed against the start line; the rest re-drawn
 *                from today's prediction, so the plan always shows what is needed from here
 *   vsLine       ahead/behind the start line today; change = movement since the last logged day
 * Plus where the missing marks are (subject, chapter) and when revision starts. Null without a goal or prediction.
 */
export function roadmap(plan: GoalPlan, gains: GoalInput["gains"], today: Date, exam: Date, history: DayScore[] = [], revisionDays = FINAL_STRETCH_DAYS): Roadmap | null {
  if (plan.target === null || plan.projected === null) return null;
  const target = plan.target;
  const now = indiaDay(today);
  const t0 = dayNo(now);
  const tE = dayNo(indiaDay(exam));
  const past = history.filter((h) => h.date < now).sort((a, b) => a.date.localeCompare(b.date));
  let k = past.length;
  while (k > 0 && past[k - 1].target === target) k--;
  const run = past.slice(k);
  const start = run.length ? { date: run[0].date, score: run[0].projected } : { date: now, score: plan.projected };
  const tS = dayNo(start.date);
  const total = Math.max(1, tE - tS);
  const line = (d: number) => start.score + ((target - start.score) * (d - tS)) / total;
  const ahead = Math.max(1, tE - t0);
  const redrawn = (d: number) => plan.projected! + ((target - plan.projected!) * (d - t0)) / ahead;
  const hadOn = (date: string) => {
    let v: number | null = null;
    for (const h of run) if (h.date <= date) v = h.projected;
    return v;
  };

  const step = Math.max(7, Math.round(total / ROADMAP_STEPS));
  const checkpoints: Checkpoint[] = [];
  let nextSet = false;
  for (let d = tS + step; d < tE - step / 2; d += step) {
    const date = dayIso(d);
    if (d < t0) {
      const score = Math.round(line(d));
      const had = hadOn(date);
      checkpoints.push({ date, score, had, state: had !== null && had >= score ? "met" : "missed" });
    } else {
      checkpoints.push({ date, score: Math.round(Math.max(plan.projected, redrawn(d))), had: null, state: nextSet ? "future" : "next" });
      nextSet = true;
    }
  }
  checkpoints.push({ date: dayIso(tE), score: Math.max(target, plan.projected), had: null, state: "exam" });

  const prev = past.at(-1);
  const lost: Record<SubjectGroup, number> = { physics: 0, chemistry: 0, biology: 0 };
  for (const g of gains) {
    const s = groupOfChapter(g.chapterId);
    if (s && g.marks > 0) lost[s] += g.marks;
  }
  const bySubject = (Object.entries(lost) as [SubjectGroup, number][])
    .map(([subject, m]) => ({ subject, marks: Math.round(m) }))
    .filter((x) => x.marks > 0)
    .sort((a, b) => b.marks - a.marks);
  const topChapters = gains
    .filter((g) => g.marks >= 1)
    .sort((a, b) => b.marks - a.marks || a.chapterId.localeCompare(b.chapterId))
    .slice(0, TOP_CHAPTERS)
    .map((g) => ({ chapterId: g.chapterId, marks: Math.round(g.marks) }));
  const revise = tE - revisionDays;
  return {
    start,
    checkpoints,
    vsLine: Math.round(plan.projected - line(t0)),
    change: prev ? { from: prev.projected, date: prev.date, delta: plan.projected - prev.projected } : null,
    bySubject,
    topChapters,
    reviseFrom: revise > t0 ? dayIso(revise) : null,
  };
}
