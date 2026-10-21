/**
 * Score predictor — an honest estimate of the student's NEET Biology score (out of 360) if the exam were today.
 * Deterministic statistics, no LLM. Always a RANGE, never a promise.
 *
 *  1. From recent marked attempts: per chapter, answered / correct; overall attempt rate (answered ÷ gradable).
 *  2. Chapter accuracy is shrunk towards the student's overall accuracy (SHRINK pseudo-answers), so a chapter seen in
 *     2 questions does not swing the estimate; overall accuracy itself uses Laplace's (correct+1)/(answered+2).
 *  3. Expected score = Σ_chapter w_c × attemptRate × (4·acc_c − 1·(1 − acc_c)), where w_c is the chapter's expected
 *     number of questions in a 90-question Biology paper (from the 2027 forecast).
 *  4. 90% range = ± 1.645 × √(exam-day luck + uncertainty about each chapter's accuracy).
 *  5. "Where the marks are": marks gained if a chapter's accuracy rose to TARGET_ACC.
 * Needs at least MIN_ANSWERED answered questions; otherwise it says there is not enough data yet.
 */
import type { MarkingResult } from "@/lib/types";

export const MIN_ANSWERED = 40;
export const SHRINK = 5;
export const TARGET_ACC = 0.85;
export const BIOLOGY_QUESTIONS = 90;
const Z90 = 1.645;

export interface Prediction {
  enoughData: boolean;
  answered: number;
  accuracy: number | null;
  attemptRate: number | null;
  score: number | null;
  low: number | null;
  high: number | null;
  maxScore: number;
  gains: { chapterId: string; marks: number; accuracy: number; answered: number }[];
}

const round5 = (x: number) => Math.round(x / 5) * 5;

export function predictScore(results: MarkingResult[], chapterWeights: Map<string, number>, correctMarks = 4, wrongMarks = -1): Prediction {
  const maxScore = BIOLOGY_QUESTIONS * correctMarks;
  const per = new Map<string, { answered: number; correct: number }>();
  let answered = 0;
  let correct = 0;
  let gradable = 0;
  for (const r of results) {
    for (const q of r.questions) {
      if (q.outcome === "correct" || q.outcome === "wrong" || q.outcome === "unattempted") gradable++;
      if (q.outcome !== "correct" && q.outcome !== "wrong") continue;
      answered++;
      if (q.outcome === "correct") correct++;
      if (!q.chapterId) continue;
      const c = per.get(q.chapterId) ?? { answered: 0, correct: 0 };
      c.answered++;
      if (q.outcome === "correct") c.correct++;
      per.set(q.chapterId, c);
    }
  }
  const empty: Prediction = { enoughData: false, answered, accuracy: null, attemptRate: null, score: null, low: null, high: null, maxScore, gains: [] };
  if (answered < MIN_ANSWERED || chapterWeights.size === 0) return { ...empty, accuracy: answered ? correct / answered : null };

  // Laplace (+1/+2) so a perfect record still leaves some doubt: nobody is certain of full marks.
  const g = (correct + 1) / (answered + 2);
  const rate = gradable ? answered / gradable : 1;
  const totalW = [...chapterWeights.values()].reduce((a, b) => a + b, 0);
  const span = correctMarks - wrongMarks; // 5 marks between a right and a wrong answer
  let mean = 0;
  let variance = 0;
  const gains: Prediction["gains"] = [];
  for (const [chapterId, raw] of chapterWeights) {
    const w = (raw / totalW) * BIOLOGY_QUESTIONS;
    const c = per.get(chapterId) ?? { answered: 0, correct: 0 };
    const acc = (c.correct + SHRINK * g) / (c.answered + SHRINK);
    const n = w * rate; // questions of this chapter the student would answer
    mean += n * (correctMarks * acc + wrongMarks * (1 - acc));
    variance += n * span * span * acc * (1 - acc); // exam-day luck
    variance += (n * span) ** 2 * ((acc * (1 - acc)) / (c.answered + SHRINK + 1)); // not knowing acc exactly
    if (acc < TARGET_ACC) gains.push({ chapterId, marks: n * span * (TARGET_ACC - acc), accuracy: acc, answered: c.answered });
  }
  const sd = Math.sqrt(variance);
  const clamp = (x: number) => Math.max(BIOLOGY_QUESTIONS * wrongMarks, Math.min(maxScore, x));
  return {
    enoughData: true,
    answered,
    accuracy: correct / answered,
    attemptRate: rate,
    score: clamp(round5(mean)),
    low: clamp(round5(mean - Z90 * sd)),
    high: clamp(round5(mean + Z90 * sd)),
    maxScore,
    gains: gains
      .sort((a, b) => b.marks - a.marks)
      .slice(0, 3)
      .map((x) => ({ ...x, marks: Math.round(x.marks) })),
  };
}

/** Chapter weights from concept-level forecasts: expected questions summed per chapter. */
export function chapterWeightsFromForecast(
  forecasts: { conceptId: string; expectedQuestions: number }[],
  chapterOf: Map<string, string>,
): Map<string, number> {
  const w = new Map<string, number>();
  for (const f of forecasts) {
    const ch = chapterOf.get(f.conceptId);
    if (!ch || !(f.expectedQuestions > 0)) continue;
    w.set(ch, (w.get(ch) ?? 0) + f.expectedQuestions);
  }
  return w;
}
