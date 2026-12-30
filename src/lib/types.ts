import type { SubjectId } from "@/config/neetPattern";

export type OptionLabel = "A" | "B" | "C" | "D";

/**
 * Answer stored for a question: a label; several labels when the official final key accepts more than one
 * option (each earns full marks); BONUS for a dropped question; null when no confirmed key is known.
 */
export type AnswerKey = OptionLabel | OptionLabel[] | "BONUS" | null;

export type QuestionStyle =
  | "direct"
  | "assertion-reason"
  | "statement-based"
  | "match-the-column"
  | "multi-statement"
  | "diagram"
  | "numerical"
  | "other";

export type QuestionSource = "pyq" | "generated" | "manual" | "exemplar";
export type QuestionStatus = "draft" | "approved" | "rejected";

export interface Option {
  label: OptionLabel;
  textEn: string;
  textHi?: string | null;
}

export interface Question {
  id: string;
  source: QuestionSource;
  subject: SubjectId;
  chapterId?: string | null;
  conceptIds?: string[];
  stemEn: string;
  stemHi?: string | null;
  options: Option[];
  answer: AnswerKey;
  style: QuestionStyle;
  difficulty?: number | null; // 0 (easy) – 1 (hard)
  ncertRef?: string | null;
  hasDiagram?: boolean;
  diagramPath?: string | null;
  status: QuestionStatus;
}

/** The minimum the marker needs to know about each question in a test. */
export interface TestQuestion {
  questionId: string;
  subject: SubjectId;
  chapterId?: string | null;
  answer: AnswerKey;
  /** Question number as printed in the source paper; needed for "answer any N" groups (Section B). */
  qNo?: number | null;
  /** Official key of a numerical-value question (questions.answer_numeric, see lib/numericAnswer.ts). */
  numericKey?: string | null;
  /** Present for a one-or-more-correct question (JEE Advanced): the accepted sets of options; null = no usable key. */
  multiKey?: OptionLabel[][] | null;
  /** This question's own marks when they differ from the pattern; partial = +1 per correct option ticked. */
  marks?: { correct: number; wrong: number; partial?: boolean } | null;
}

export interface Test {
  id: string;
  patternId: string;
  questions: TestQuestion[];
}

export interface StudentResponse {
  questionId: string;
  /** null = viewed but left blank. */
  chosen: OptionLabel | null;
  timeTakenSec?: number;
  /** ISO timestamp; when present, the latest response for a question wins. */
  answeredAt?: string;
  /** Self-reported confidence 0–1 (optional, used by the Coach). */
  confidence?: number;
  /** The student marked it for review ("not sure"); exam-skills analysis only, never affects marks. */
  marked?: boolean;
  /** Typed answer to a numerical-value question (JEE Main); null/absent = left blank. */
  numeric?: string | null;
  /** Options ticked in a one-or-more-correct question (JEE Advanced). */
  chosenMulti?: OptionLabel[];
}

/** excluded = not evaluated under an "answer any N" rule (Section B): neither marks nor max marks. */
export type QuestionOutcome = "correct" | "wrong" | "unattempted" | "bonus" | "ungraded" | "excluded";

export interface QuestionResult {
  questionId: string;
  subject: SubjectId;
  chapterId: string | null;
  outcome: QuestionOutcome;
  marks: number;
  chosen: OptionLabel | null;
  answer: AnswerKey;
  timeTakenSec: number | null;
  confidence: number | null;
  /** Present (true) when the student marked the question for review; exam-skills analysis only. */
  marked?: true;
  /** Typed answer and official key text of a numerical-value question. */
  numeric?: string | null;
  numericKey?: string | null;
  /** One-or-more-correct question: options ticked and the accepted sets of the official key. */
  chosenMulti?: OptionLabel[];
  multiKey?: OptionLabel[][] | null;
  /** Only correct options ticked, but not all of them (outcome stays "wrong" for the analysis, marks are positive). */
  partial?: true;
  /** This question's own marks, when they differ from the pattern (JEE Advanced). */
  marksCorrect?: number;
}

export interface Tally {
  score: number;
  maxScore: number;
  correct: number;
  wrong: number;
  unattempted: number;
  bonus: number;
  ungraded: number;
  excluded: number;
}

export interface MarkingResult {
  testId: string;
  patternId: string;
  total: Tally;
  /** correct / (correct + wrong); 0 when nothing attempted. */
  accuracy: number;
  /** (correct + wrong) / gradable questions. */
  attemptRate: number;
  totalTimeSec: number;
  bySubject: Partial<Record<SubjectId, Tally>>;
  byChapter: Record<string, Tally>;
  questions: QuestionResult[];
  wrongQuestionIds: string[];
  warnings: string[];
}

export type MistakeType =
  | "concept-gap"
  | "careless"
  | "calculation"
  | "guessing-loss"
  | "time-pressure";
