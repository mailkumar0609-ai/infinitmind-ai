/**
 * Exam skills — how a student TAKES the paper, apart from what they know. From the per-question record of their mocks
 * (time on each question, whether they marked it for review, right / wrong / blank). Deterministic; never changes marks.
 *
 *   skillMarks()  marks a mock could have won back with exam technique alone (no new learning):
 *                   quick guesses   wrong answers given in under QUICK_SEC seconds: skipping them saves the −1
 *                   unsure answers  answers marked for review: if, together, they cost marks, skipping them wins it back
 *                   time sinks      minutes spent on questions that still went wrong (over SINK_SEC), while questions
 *                                   at the end were left blank: that time, at the student's own pace and accuracy, is
 *                                   worth an estimated number of marks (shown as an estimate)
 *   odds()        the student's own chance of being right: quick answers, unsure answers, other answers. Under NEET's
 *                 +4 / −1 an answer pays off on average when it is right more than 20% of the time (4p − (1 − p) > 0);
 *                 we use ATTEMPT_FROM (25%) for a safety margin.
 *   strategy()    a personal exam-day plan from the last mocks: subject order (most marks per minute first), minutes
 *                 per subject (the 3 hours minus REVIEW_MIN, shared by the student's own pace), clock checkpoints from
 *                 2 pm, a first-pass time limit per question, and the student's own attempt-or-skip rule.
 */
import { groupOf, type SubjectGroup } from "@/config/neetPattern";
import type { MarkingResult } from "@/lib/types";

export const QUICK_SEC = 15;
export const SINK_SEC = 180;
export const ATTEMPT_FROM = 0.25;
export const MIN_FOR_ODDS = 8;
export const REVIEW_MIN = 10;
export const EXAM_START_HOUR = 14;
export const CORRECT = 4;
export const WRONG = -1;

type Q = MarkingResult["questions"][number] & { marked?: boolean };

export interface SkillMarks {
  quickGuesses: { count: number; marks: number };
  unsure: { count: number; right: number; marks: number };
  timeSinks: { count: number; minutes: number; blankAtEnd: number; estMarks: number };
  total: number;
}

const answered = (q: Q) => q.outcome === "correct" || q.outcome === "wrong";

export function skillMarks(r: { questions: Q[] }): SkillMarks {
  const qs = r.questions;
  const quick = qs.filter((q) => q.outcome === "wrong" && q.timeTakenSec !== null && q.timeTakenSec < QUICK_SEC);
  const unsure = qs.filter((q) => q.marked && answered(q));
  const uRight = unsure.filter((q) => q.outcome === "correct").length;
  const uMarks = CORRECT * uRight + WRONG * (unsure.length - uRight);
  const sinks = qs.filter((q) => q.outcome === "wrong" && (q.timeTakenSec ?? 0) > SINK_SEC);
  const sinkSec = sinks.reduce((a, q) => a + (q.timeTakenSec ?? 0), 0);
  // blanks at the end: unattempted questions in the last quarter of the paper
  const tail = qs.slice(Math.floor(qs.length * 0.75));
  const blankAtEnd = tail.filter((q) => q.outcome === "unattempted").length;
  const right = qs.filter((q) => q.outcome === "correct");
  const avgRightSec = right.length ? right.reduce((a, q) => a + (q.timeTakenSec ?? 0), 0) / right.length : 0;
  const acc = qs.filter(answered).length ? right.length / qs.filter(answered).length : 0;
  const couldAnswer = avgRightSec > 0 ? Math.min(blankAtEnd, Math.floor(sinkSec / avgRightSec)) : 0;
  const perAnswer = CORRECT * acc + WRONG * (1 - acc);
  const estMarks = sinks.length && blankAtEnd ? Math.max(0, Math.round(couldAnswer * perAnswer)) : 0;
  const q = { count: quick.length, marks: quick.length }; // each skipped wrong guess saves the −1
  const u = { count: unsure.length, right: uRight, marks: uMarks < 0 ? -uMarks : 0 };
  const t = { count: sinks.length, minutes: Math.round(sinkSec / 60), blankAtEnd, estMarks };
  return { quickGuesses: q, unsure: u, timeSinks: t, total: q.marks + u.marks + t.estMarks };
}

export interface Odds {
  /** Chance of being right and average marks per answer, per kind of answer; null when too few to tell. */
  quick: { n: number; p: number | null; perAnswer: number | null };
  unsure: { n: number; p: number | null; perAnswer: number | null };
  other: { n: number; p: number | null; perAnswer: number | null };
}

const odd = (qs: Q[]) => {
  const n = qs.length;
  const p = n >= MIN_FOR_ODDS ? qs.filter((q) => q.outcome === "correct").length / n : null;
  return { n, p: p === null ? null : Math.round(p * 100) / 100, perAnswer: p === null ? null : Math.round((CORRECT * p + WRONG * (1 - p)) * 100) / 100 };
};

/** The student's own odds across the given mocks. */
export function odds(mocks: { questions: Q[] }[]): Odds {
  const all = mocks.flatMap((m) => m.questions).filter(answered);
  const quick = all.filter((q) => q.timeTakenSec !== null && q.timeTakenSec < QUICK_SEC);
  const unsure = all.filter((q) => q.marked && !quick.includes(q));
  const other = all.filter((q) => !quick.includes(q) && !unsure.includes(q));
  return { quick: odd(quick), unsure: odd(unsure), other: odd(other) };
}

export interface SubjectPlan {
  subject: SubjectGroup;
  questions: number;
  minutes: number;
  /** Clock time (24h "HH:MM") by which this subject should be done, starting at 2 pm in this order. */
  doneBy: string;
  marksPerMinute: number;
}

export interface Strategy {
  order: SubjectPlan[];
  reviewMinutes: number;
  /** First pass: move on after this many seconds and mark it for review. */
  firstPassSec: number;
  /** Attempt unsure questions in the second pass? null when there is too little evidence. */
  attemptUnsure: boolean | null;
  unsureP: number | null;
  skipQuickGuesses: boolean;
}

const clock = (mins: number) => `${String(EXAM_START_HOUR + Math.floor(mins / 60)).padStart(2, "0")}:${String(Math.round(mins % 60)).padStart(2, "0")}`;

/**
 * A personal exam-day plan from the student's recent full mocks. `paper`: questions per subject group in the real
 * paper and its minutes (from config). Null without a mock that has times.
 */
export function strategy(mocks: { questions: Q[] }[], paper: { questions: Record<SubjectGroup, number>; minutes: number }): Strategy | null {
  const qs = mocks.flatMap((m) => m.questions);
  const timed = qs.filter((q) => (q.timeTakenSec ?? 0) > 0);
  if (timed.length < 30) return null;
  const groups = (Object.keys(paper.questions) as SubjectGroup[]).filter((g) => paper.questions[g] > 0);
  const stat = new Map(groups.map((g) => [g, { sec: 0, n: 0, marks: 0 }]));
  for (const q of timed) {
    const g = groupOf(q.subject);
    const s = stat.get(g);
    if (!s) continue;
    s.sec += q.timeTakenSec ?? 0;
    s.n++;
    s.marks += q.outcome === "correct" ? CORRECT : q.outcome === "wrong" ? WRONG : 0;
  }
  // each subject's need = its questions × the student's own seconds per question (a default of 60 s when unseen)
  const need = new Map(groups.map((g) => {
    const s = stat.get(g)!;
    const perQ = s.n ? s.sec / s.n : 60;
    return [g, paper.questions[g] * perQ] as const;
  }));
  const total = [...need.values()].reduce((a, b) => a + b, 0);
  const work = paper.minutes - REVIEW_MIN;
  const mpm = (g: SubjectGroup) => {
    const s = stat.get(g)!;
    return s.sec > 0 ? s.marks / (s.sec / 60) : 0;
  };
  const ordered = [...groups].sort((a, b) => mpm(b) - mpm(a) || paper.questions[b] - paper.questions[a]);
  let used = 0;
  const order: SubjectPlan[] = ordered.map((g) => {
    const minutes = Math.max(5, Math.round((need.get(g)! / total) * work));
    used += minutes;
    return { subject: g, questions: paper.questions[g], minutes, doneBy: clock(used), marksPerMinute: Math.round(mpm(g) * 100) / 100 };
  });
  // rounding: the last subject absorbs the difference so the plan ends exactly REVIEW_MIN before the end
  const diff = work - used;
  if (order.length && diff !== 0) {
    order[order.length - 1].minutes += diff;
    let acc = 0;
    for (const o of order) {
      acc += o.minutes;
      o.doneBy = clock(acc);
    }
  }
  const rightSecs = timed.filter((q) => q.outcome === "correct").map((q) => q.timeTakenSec!).sort((a, b) => a - b);
  const median = rightSecs.length ? rightSecs[Math.floor(rightSecs.length / 2)] : 60;
  const o = odds(mocks);
  return {
    order,
    reviewMinutes: REVIEW_MIN,
    firstPassSec: Math.min(150, Math.max(45, Math.round((median * 1.5) / 5) * 5)),
    attemptUnsure: o.unsure.p === null ? null : o.unsure.p >= ATTEMPT_FROM,
    unsureP: o.unsure.p,
    skipQuickGuesses: o.quick.p !== null && o.quick.p < ATTEMPT_FROM,
  };
}
