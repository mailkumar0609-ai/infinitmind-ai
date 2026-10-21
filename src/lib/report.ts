/**
 * Report-card helpers. Pure functions only (no DB, no LLM): they turn database rows into the Marker's input,
 * and the Marker's MarkingResult into the tables the report card shows.
 */
import type { ExamPattern, SubjectId } from "@/config/neetPattern";
import type { AnswerKey, MarkingResult, OptionLabel, StudentResponse, Tally, Test } from "@/lib/types";

/** Bump when the stored report shape or marking inputs change, so old reports can be re-marked if needed. */
export const MARKER_VERSION = "s10-v1";

export interface KeyRow {
  questionId: string;
  subject: SubjectId;
  chapterId: string | null;
  answer: string | null;
}

export interface ResponseRow {
  question_id: string;
  chosen: string | null;
  time_taken_sec: number | null;
  confidence: number | null;
  answered_at: string | null;
}

const LABELS = new Set(["A", "B", "C", "D"]);

/** Anything that is not A–D or BONUS is treated as "no key" (null), so the Marker leaves it ungraded. */
export function toAnswerKey(v: string | null | undefined): AnswerKey {
  if (v === "BONUS") return "BONUS";
  return v && LABELS.has(v) ? (v as OptionLabel) : null;
}

export function toMarkingInput(
  testId: string,
  patternId: string,
  keys: KeyRow[],
  rows: ResponseRow[],
): { test: Test; responses: StudentResponse[] } {
  const test: Test = {
    id: testId,
    patternId,
    questions: keys.map((k) => ({
      questionId: k.questionId,
      subject: k.subject,
      chapterId: k.chapterId,
      answer: toAnswerKey(k.answer),
    })),
  };
  const responses: StudentResponse[] = rows.map((r) => ({
    questionId: r.question_id,
    chosen: r.chosen && LABELS.has(r.chosen) ? (r.chosen as OptionLabel) : null,
    ...(r.time_taken_sec != null ? { timeTakenSec: r.time_taken_sec } : {}),
    ...(r.confidence != null ? { confidence: r.confidence } : {}),
    ...(r.answered_at ? { answeredAt: r.answered_at } : {}),
  }));
  return { test, responses };
}

export const tallyQuestions = (t: Tally) => t.correct + t.wrong + t.unattempted + t.bonus + t.ungraded;

/** Share of the available marks scored; can be negative. null when nothing in this group was gradable. */
export const scoreShare = (t: Tally): number | null => (t.maxScore > 0 ? t.score / t.maxScore : null);

export interface ChapterRow {
  chapterId: string;
  name: string;
  questions: number;
  correct: number;
  wrong: number;
  skipped: number;
  score: number;
  maxScore: number;
  share: number | null;
}

/** Chapters ordered weakest first (lowest share of marks), then by more questions, then by name. */
export function chapterTable(byChapter: MarkingResult["byChapter"], names: Map<string, string>): ChapterRow[] {
  return Object.entries(byChapter)
    .map(([chapterId, t]) => ({
      chapterId,
      name: names.get(chapterId) ?? chapterId,
      questions: tallyQuestions(t),
      correct: t.correct,
      wrong: t.wrong,
      skipped: t.unattempted,
      score: t.score,
      maxScore: t.maxScore,
      share: scoreShare(t),
    }))
    .sort(
      (a, b) =>
        (a.share ?? Infinity) - (b.share ?? Infinity) || b.questions - a.questions || a.name.localeCompare(b.name),
    );
}

/** Marks lost to negative marking (wrong answers only). */
export const negativeMarksLost = (r: MarkingResult, p: ExamPattern) => r.total.wrong * Math.abs(p.marking.wrong);

/** Marks left on the table: wrong + skipped questions × marks for a correct answer. */
export const marksMissed = (r: MarkingResult, p: ExamPattern) =>
  (r.total.wrong + r.total.unattempted) * p.marking.correct + negativeMarksLost(r, p);

export interface SectionRef {
  id: string;
  sectionNo: string;
  title: string;
  chapterId: string;
}

export interface SectionToRevise extends SectionRef {
  wrong: number;
  skipped: number;
}

/**
 * NCERT sections behind the questions the student got wrong or skipped, most misses first (wrong counts
 * before skipped). Questions without a mapped section are left out.
 */
export function sectionsToRevise(
  r: MarkingResult,
  sectionOf: Map<string, SectionRef>,
  limit = 6,
): SectionToRevise[] {
  const acc = new Map<string, SectionToRevise>();
  for (const q of r.questions) {
    if (q.outcome !== "wrong" && q.outcome !== "unattempted") continue;
    const s = sectionOf.get(q.questionId);
    if (!s) continue;
    const row = acc.get(s.id) ?? { ...s, wrong: 0, skipped: 0 };
    if (q.outcome === "wrong") row.wrong++;
    else row.skipped++;
    acc.set(s.id, row);
  }
  return [...acc.values()]
    .sort((a, b) => b.wrong + b.skipped - (a.wrong + a.skipped) || b.wrong - a.wrong || a.id.localeCompare(b.id))
    .slice(0, limit);
}

/** "1 h 05 min", "12 min", "45 s". */
export function formatDuration(totalSec: number): string {
  const s = Math.max(0, Math.round(totalSec));
  if (s < 60) return `${s} s`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m} min`;
  return `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, "0")} min`;
}

export const percent = (x: number | null) => (x === null ? "–" : `${Math.round(x * 100)}%`);
