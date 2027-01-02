/**
 * Likely JEE Advanced score as a range, from the student's own JEE Advanced questions. Pure, no AI. Marks differ by year and
 * section, so each question counts as the share of its own marks that was won; every subject has the same weight (120 of 360).
 */
import { EXAM_SUBJECTS, JEE_ADVANCED_MAX, JEE_ADVANCED_MOCK, JEE_ADVANCED_PATTERN, type SubjectId } from "@/config/neetPattern";
import type { JeeAttempt } from "./progress";

const RECENT_DAYS = 60;
/** Questions needed in each subject before a range is shown. */
export const ADVANCED_MIN_QUESTIONS = 20;
/** An attempt with fewer answers than this share was only opened: its blanks say nothing. */
const SERIOUS_ATTEMPT = 0.3;
const Z90 = 1.645;
/** Practice is never exactly the exam: 5 points of accuracy (agents/predictor.ts PRACTICE_GAP), as a share of the marks. */
const GAP = 0.06;

export interface AdvancedPrediction {
  enoughData: boolean;
  questions: number;
  needed: number;
  score: number | null;
  low: number | null;
  high: number | null;
  maxScore: number;
  subjects: { subject: SubjectId; percent: number | null; needed: number }[];
  /** Official qualifying rule: "likely" when even the low end of the total passes, "possible" when the middle does. */
  lists: { id: string; chance: "likely" | "possible" | "no" }[];
}

export function predictAdvanced(attempts: JeeAttempt[], now = Date.now()): AdvancedPrediction {
  const seen = new Set<string>();
  const shares = new Map<SubjectId, number[]>(EXAM_SUBJECTS["jee-main"].map((s) => [s, []]));
  const recent = attempts.filter((a) => a.exam === "jee-advanced" && a.result.attemptRate >= SERIOUS_ATTEMPT && Date.parse(a.submittedAt) >= now - RECENT_DAYS * 86_400_000);
  // a question seen twice counts once, with its first answer: the second one is remembered, not solved
  for (const a of [...recent].sort((x, y) => x.submittedAt.localeCompare(y.submittedAt))) {
    for (const q of a.result.questions) {
      if (seen.has(q.questionId) || !["correct", "wrong", "unattempted"].includes(q.outcome)) continue;
      seen.add(q.questionId);
      shares.get(q.subject)?.push(q.marks / (q.marksCorrect ?? JEE_ADVANCED_PATTERN.marking.correct));
    }
  }
  const parts = [...shares].map(([subject, x]) => {
    const n = x.length;
    const mean = n ? x.reduce((a, b) => a + b, 0) / n : 0;
    const spread = n > 1 ? x.reduce((a, b) => a + (b - mean) ** 2, 0) / (n - 1) : 1;
    // error of the average so far, plus the luck of the 34 questions of one exam day
    const perExam = JEE_ADVANCED_MOCK.papers.flat().reduce((s, p) => s + p.questions, 0);
    return { subject, n, mean, variance: Math.max(spread, 0.1) * (1 / Math.max(1, n) + 1 / perExam) };
  });
  const enoughData = parts.every((p) => p.n >= ADVANCED_MIN_QUESTIONS);
  const mean = parts.reduce((s, p) => s + p.mean, 0) / parts.length;
  const sd = Math.sqrt(parts.reduce((s, p) => s + p.variance, 0) / parts.length ** 2 + GAP ** 2);
  const points = (x: number) => Math.max(0, Math.min(JEE_ADVANCED_MAX, Math.round((x * JEE_ADVANCED_MAX) / 5) * 5));
  return {
    enoughData,
    questions: parts.reduce((s, p) => s + p.n, 0),
    needed: parts.reduce((s, p) => s + Math.max(0, ADVANCED_MIN_QUESTIONS - p.n), 0),
    score: enoughData ? points(mean) : null,
    low: enoughData ? points(mean - Z90 * sd) : null,
    high: enoughData ? points(mean + Z90 * sd) : null,
    maxScore: JEE_ADVANCED_MAX,
    subjects: parts.map((p) => ({ subject: p.subject, percent: p.n >= ADVANCED_MIN_QUESTIONS ? Math.round(p.mean * 100) : null, needed: Math.max(0, ADVANCED_MIN_QUESTIONS - p.n) })),
    lists: enoughData
      ? JEE_ADVANCED_MOCK.qualify.lists.map((l) => {
          const subjectsOk = parts.every((p) => p.mean * 100 >= l.subject);
          return { id: l.id, chance: subjectsOk && (mean - Z90 * sd) * 100 >= l.total ? "likely" : (subjectsOk && mean * 100 >= l.total ? "possible" : "no") };
        })
      : [],
  };
}
