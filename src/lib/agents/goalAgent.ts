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

export interface Roadmap {
  /** Score to reach by each date to stay on the path to the target (about monthly, the last one is the exam). */
  checkpoints: { date: string; score: number }[];
  /** Marks the student can still win per subject (chapters below the target accuracy). */
  bySubject: { subject: SubjectGroup; marks: number }[];
  /** The chapters worth the most marks for this student, biggest first. */
  topChapters: { chapterId: string; marks: number }[];
  /** First day of the revision phase (FINAL_STRETCH_DAYS before the exam), null if it has started. */
  reviseFrom: string | null;
}

const ROADMAP_STEPS = 6;
const TOP_CHAPTERS = 5;
const isoDay = (d: Date) => d.toISOString().slice(0, 10);

/**
 * The concrete plan behind a goal: dated score checkpoints on a straight path from today's prediction to the target,
 * where the missing marks are (by subject and chapter), and when revision starts. Null without a goal or prediction.
 */
export function roadmap(plan: GoalPlan, gains: GoalInput["gains"], today: Date, exam: Date): Roadmap | null {
  if (plan.target === null || plan.projected === null) return null;
  const total = Math.max(1, Math.round((exam.getTime() - today.getTime()) / 86_400_000));
  const step = Math.max(7, Math.round(total / ROADMAP_STEPS));
  const checkpoints: Roadmap["checkpoints"] = [];
  for (let d = step; d < total - step / 2; d += step) {
    const score = Math.round(plan.projected + (Math.max(0, plan.target - plan.projected) * d) / total);
    checkpoints.push({ date: isoDay(new Date(today.getTime() + d * 86_400_000)), score });
  }
  checkpoints.push({ date: isoDay(exam), score: Math.max(plan.target, plan.projected) });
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
  const revise = new Date(exam.getTime() - FINAL_STRETCH_DAYS * 86_400_000);
  return { checkpoints, bySubject, topChapters, reviseFrom: revise > today ? isoDay(revise) : null };
}
