/**
 * Score predictor — an honest estimate of the student's NEET score (out of 720) if the exam were today, and of each
 * subject's part (Physics 180, Chemistry 180, Biology 360). Deterministic statistics, no LLM. Always a RANGE, never
 * a promise. Each subject group is predicted on its own (predictScore), from the student's answers in that subject
 * only, then the parts are added (predictPaper): the total needs enough answers in every subject.
 *
 *  1. From recent marked attempts: per chapter, answered / correct; overall attempt rate (answered ÷ gradable).
 *  2. Chapter accuracy is shrunk towards the student's overall accuracy (SHRINK pseudo-answers), so a chapter seen in
 *     2 questions does not swing the estimate; overall accuracy itself uses Laplace's (correct+1)/(answered+2).
 *  3. Expected score = Σ_chapter w_c × attemptRate × (4·acc_c − 1·(1 − acc_c)), where w_c is the chapter's expected
 *     number of questions in that subject's part of the paper (from the 2027 forecast of that subject).
 *  4. 90% range = ± 1.645 × √(exam-day luck + uncertainty about each chapter's accuracy + the three doubts that move every
 *     question the same way: overall accuracy, attempt rate, and PRACTICE_GAP, because practice is never exactly the exam).
 *     Checked on made-up students of known ability in predictorCalibration.test.ts.
 *  5. "Where the marks are": marks gained if a chapter's accuracy rose to TARGET_ACC.
 * Needs at least MIN_ANSWERED answered questions per 90 questions of the part (Biology 40, Physics / Chemistry 20);
 * otherwise it says there is not enough data yet.
 */
import type { MarkingResult } from "@/lib/types";
import { GROUPS, NEET_UG_PATTERN, SUBJECT_GROUPS, groupOf, type SubjectGroup, type SubjectId } from "@/config/neetPattern";

export const MIN_ANSWERED = 40;
export const SHRINK = 5;
export const TARGET_ACC = 0.85;
export const BIOLOGY_QUESTIONS = 90;
/**
 * How far accuracy in practice and in the exam may differ (one standard deviation, as a share of answers). An assumption until real
 * results are in: 0.05 means that two in three students land within 5 points of their practice accuracy.
 */
export const PRACTICE_GAP = 0.05;

/** Questions of each subject group in the paper (config, never hard-coded). */
export const partQuestions = (g: SubjectGroup): number =>
  NEET_UG_PATTERN.sections.filter((s) => SUBJECT_GROUPS[g].includes(s.subject)).reduce((n, s) => n + s.questions, 0);

/** Answered questions needed before a part is predicted. */
export const minAnsweredFor = (questions: number): number => Math.ceil((MIN_ANSWERED * questions) / BIOLOGY_QUESTIONS);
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
  /** Every forecast chapter: expected questions in the paper, the student's (shrunk) accuracy, answers seen. */
  chapters: { chapterId: string; questions: number; accuracy: number; answered: number }[];
  /** Answered questions still needed before this prediction is made (0 once there is enough data). */
  needed: number;
}

interface Part extends Prediction {
  mean: number;
  /** Luck and doubts of this part alone. */
  variance: number;
  /** Doubt shared by all parts (standard deviation in marks): it adds up instead of averaging out. */
  common: number;
}

const round5 = (x: number) => Math.round(x / 5) * 5;

export function predictScore(
  results: MarkingResult[],
  chapterWeights: Map<string, number>,
  questions = BIOLOGY_QUESTIONS,
  correctMarks = 4,
  wrongMarks = -1,
): Prediction {
  return strip(predictPart(results, chapterWeights, questions, correctMarks, wrongMarks));
}

function strip(p: Part): Prediction {
  const { mean, variance, common, ...rest } = p;
  void [mean, variance, common];
  return rest;
}

function predictPart(results: MarkingResult[], chapterWeights: Map<string, number>, questions: number, correctMarks: number, wrongMarks: number): Part {
  const maxScore = questions * correctMarks;
  const minAnswered = minAnsweredFor(questions);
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
  const empty: Part = {
    enoughData: false,
    answered,
    accuracy: answered ? correct / answered : null,
    attemptRate: null,
    score: null,
    low: null,
    high: null,
    maxScore,
    gains: [],
    chapters: [],
    needed: Math.max(0, minAnswered - answered),
    mean: 0,
    variance: 0,
    common: 0,
  };
  if (answered < minAnswered || chapterWeights.size === 0) return empty;

  // Laplace (+1/+2) so a perfect record still leaves some doubt: nobody is certain of full marks.
  const g = (correct + 1) / (answered + 2);
  const rate = gradable ? answered / gradable : 1;
  const totalW = [...chapterWeights.values()].reduce((a, b) => a + b, 0);
  const span = correctMarks - wrongMarks; // 5 marks between a right and a wrong answer
  let mean = 0;
  let variance = 0;
  let onOverall = 0; // marks that rest on the overall accuracy, for chapters with few answers
  const gains: Prediction["gains"] = [];
  const chapters: Prediction["chapters"] = [];
  for (const [chapterId, raw] of chapterWeights) {
    const w = (raw / totalW) * questions;
    const c = per.get(chapterId) ?? { answered: 0, correct: 0 };
    const acc = (c.correct + SHRINK * g) / (c.answered + SHRINK);
    const n = w * rate; // questions of this chapter the student would answer
    mean += n * (correctMarks * acc + wrongMarks * (1 - acc));
    const each = correctMarks * acc + wrongMarks * (1 - acc);
    variance += n * (correctMarks ** 2 * acc + wrongMarks ** 2 * (1 - acc)) - w * (rate * each) ** 2; // exam-day luck, leaving out included
    onOverall += n * span * (SHRINK / (c.answered + SHRINK));
    variance += (n * span) ** 2 * ((acc * (1 - acc)) / (c.answered + SHRINK + 1)); // not knowing acc exactly
    chapters.push({ chapterId, questions: Math.round(w * 10) / 10, accuracy: Math.round(acc * 1000) / 1000, answered: c.answered });
    if (acc < TARGET_ACC) gains.push({ chapterId, marks: n * span * (TARGET_ACC - acc), accuracy: acc, answered: c.answered });
  }
  variance += onOverall ** 2 * ((g * (1 - g)) / (answered + 3)); // not knowing the overall accuracy exactly
  const r = gradable ? (answered + 1) / (gradable + 2) : 1;
  variance += ((mean / rate) ** 2 * (r * (1 - r))) / (gradable + 3); // nor the attempt rate
  const common = questions * rate * span * PRACTICE_GAP;
  const sd = Math.sqrt(variance + common ** 2);
  const clamp = (x: number) => Math.max(questions * wrongMarks, Math.min(maxScore, x));
  return {
    mean,
    variance,
    common,
    needed: 0,
    enoughData: true,
    answered,
    accuracy: correct / answered,
    attemptRate: rate,
    score: clamp(round5(mean)),
    low: clamp(round5(mean - Z90 * sd)),
    high: clamp(round5(mean + Z90 * sd)),
    maxScore,
    chapters,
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

export interface PaperPrediction extends Prediction {
  /** Each subject group's part, in paper order (Physics, Chemistry, Biology). */
  parts: { group: SubjectGroup; prediction: Prediction }[];
}

export interface SectionsPrediction extends Omit<Prediction, "chapters"> {
  parts: { subject: SubjectId; prediction: Prediction }[];
}

/** The same estimate for a paper made of plain subjects (JEE Main: Mathematics, Physics, Chemistry). */
export function predictSections(
  results: MarkingResult[],
  sections: { subject: SubjectId; questions: number; weights: Map<string, number> }[],
  correctMarks = 4,
  wrongMarks = -1,
): SectionsPrediction {
  const parts = sections.map((s) => {
    const only = results.map((r) => ({ ...r, questions: r.questions.filter((q) => q.subject === s.subject) }));
    return { subject: s.subject, part: predictPart(only, s.weights, s.questions, correctMarks, wrongMarks) };
  });
  const all = results.flatMap((r) => r.questions);
  const correct = all.filter((q) => q.outcome === "correct").length;
  const answered = parts.reduce((n, p) => n + p.part.answered, 0);
  const gradable = all.filter((q) => q.outcome === "correct" || q.outcome === "wrong" || q.outcome === "unattempted").length;
  const enough = parts.every((p) => p.part.enoughData);
  const maxScore = parts.reduce((n, p) => n + p.part.maxScore, 0);
  const minScore = sections.reduce((n, s) => n + s.questions * wrongMarks, 0);
  const mean = parts.reduce((n, p) => n + p.part.mean, 0);
  const sd = Math.sqrt(parts.reduce((n, p) => n + p.part.variance, 0) + parts.reduce((n, p) => n + p.part.common, 0) ** 2);
  const clamp = (x: number) => Math.max(minScore, Math.min(maxScore, round5(x)));
  return {
    enoughData: enough,
    answered,
    accuracy: answered ? correct / answered : null,
    attemptRate: gradable ? answered / gradable : null,
    score: enough ? clamp(mean) : null,
    low: enough ? clamp(mean - Z90 * sd) : null,
    high: enough ? clamp(mean + Z90 * sd) : null,
    maxScore,
    needed: parts.reduce((n, p) => n + p.part.needed, 0),
    gains: parts.flatMap((p) => p.part.gains).sort((a, b) => b.marks - a.marks).slice(0, 5),
    parts: parts.map((p) => ({ subject: p.subject, prediction: strip(p.part) })),
  };
}

/**
 * The full paper: each subject group predicted from its own answers and its own forecast weights, then added up.
 * The total is made only when every part has enough data; `needed` then counts the answers still missing in all
 * parts. Gains are the biggest across subjects.
 */
export function predictPaper(
  results: MarkingResult[],
  weights: Record<SubjectGroup, Map<string, number>>,
  correctMarks = 4,
  wrongMarks = -1,
): PaperPrediction {
  const parts = GROUPS.map((group) => {
    const only = results.map((r) => ({ ...r, questions: r.questions.filter((q) => groupOf(q.subject) === group) }));
    return { group, part: predictPart(only, weights[group], partQuestions(group), correctMarks, wrongMarks) };
  });
  const answered = parts.reduce((n, p) => n + p.part.answered, 0);
  const maxScore = parts.reduce((n, p) => n + p.part.maxScore, 0);
  const minScore = parts.reduce((n, p) => n + partQuestions(p.group) * wrongMarks, 0);
  const all = results.flatMap((r) => r.questions);
  const correct = all.filter((q) => q.outcome === "correct").length;
  const gradable = all.filter((q) => q.outcome === "correct" || q.outcome === "wrong" || q.outcome === "unattempted").length;
  const enough = parts.every((p) => p.part.enoughData);
  const mean = parts.reduce((n, p) => n + p.part.mean, 0);
  const sd = Math.sqrt(parts.reduce((n, p) => n + p.part.variance, 0) + parts.reduce((n, p) => n + p.part.common, 0) ** 2);
  const clamp = (x: number) => Math.max(minScore, Math.min(maxScore, x));
  return {
    enoughData: enough,
    answered,
    accuracy: answered ? correct / answered : null,
    attemptRate: enough && gradable ? answered / gradable : null,
    score: enough ? clamp(round5(mean)) : null,
    low: enough ? clamp(round5(mean - Z90 * sd)) : null,
    high: enough ? clamp(round5(mean + Z90 * sd)) : null,
    maxScore,
    gains: parts
      .flatMap((p) => p.part.gains)
      .sort((a, b) => b.marks - a.marks)
      .slice(0, 3),
    needed: parts.reduce((n, p) => n + p.part.needed, 0),
    chapters: parts.flatMap((p) => p.part.chapters),
    parts: parts.map((p) => ({ group: p.group, prediction: { ...strip(p.part), chapters: [] } })),
  };
}
