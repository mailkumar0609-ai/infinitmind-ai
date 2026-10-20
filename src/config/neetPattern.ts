/**
 * NEET UG exam pattern — kept as CONFIG, never hard-coded in logic.
 * NTA has changed the pattern several times (Section B in 2021–2024, removed in 2025).
 * When NTA publishes a new information bulletin, update this file only.
 */

export type SubjectId = "physics" | "chemistry" | "botany" | "zoology";

export interface MarkingScheme {
  correct: number;
  wrong: number;
  unattempted: number;
  /** Marks every candidate gets for a dropped / bonus question, whatever they answered. */
  bonus: number;
}

export interface SubjectSection {
  subject: SubjectId;
  /** Questions that count towards the score. */
  questions: number;
}

export interface ExamPattern {
  id: string;
  name: string;
  /** Year the pattern was confirmed against the official NTA bulletin. */
  verifiedFor: number | null;
  durationMin: number;
  optionsPerQuestion: number;
  sections: SubjectSection[];
  marking: MarkingScheme;
}

export const NEET_MARKING: MarkingScheme = {
  correct: 4,
  wrong: -1,
  unattempted: 0,
  bonus: 4,
};

/** Full NEET UG paper as conducted in 2025 and 2026: 180 compulsory questions, 720 marks, 3 hours. */
export const NEET_UG_PATTERN: ExamPattern = {
  id: "neet-ug-2026",
  name: "NEET UG (full paper)",
  verifiedFor: 2026,
  durationMin: 180,
  optionsPerQuestion: 4,
  sections: [
    { subject: "physics", questions: 45 },
    { subject: "chemistry", questions: 45 },
    { subject: "botany", questions: 45 },
    { subject: "zoology", questions: 45 },
  ],
  marking: NEET_MARKING,
};

/** MVP mock: Biology half of the paper (Botany + Zoology), 90 questions, time scaled to 90 minutes. */
export const BIOLOGY_MOCK_PATTERN: ExamPattern = {
  id: "biology-mock-90",
  name: "Biology mock (Botany + Zoology)",
  verifiedFor: null,
  durationMin: 90,
  optionsPerQuestion: 4,
  sections: [
    { subject: "botany", questions: 45 },
    { subject: "zoology", questions: 45 },
  ],
  marking: NEET_MARKING,
};

export const totalQuestions = (p: ExamPattern) =>
  p.sections.reduce((sum, s) => sum + s.questions, 0);

export const maxScore = (p: ExamPattern) => totalQuestions(p) * p.marking.correct;
