/**
 * Marker agent — deterministic scoring. NEVER call an LLM from here.
 *
 * Rules (from the exam pattern config):
 *  - correct  -> pattern.marking.correct     (+4 in NEET)
 *  - wrong    -> pattern.marking.wrong       (-1 in NEET)
 *  - blank    -> pattern.marking.unattempted (0)
 *  - BONUS    -> pattern.marking.bonus to everyone, whatever they answered
 *  - several accepted options (official key) -> any of them is correct
 *  - numerical-value question (JEE Main, q.numericKey): the typed number must match an accepted value or lie in
 *    the accepted range (lib/numericAnswer.ts); same +4 / −1 / 0; a malformed key is "ungraded"
 *  - one-or-more-correct question (JEE Advanced, q.multiKey): full marks for exactly the official set; where the year's
 *    rules say so (q.marks.partial) +1 per ticked option when only correct ones are ticked; otherwise the wrong marks
 *  - q.marks overrides the pattern's marks for that question (JEE Advanced sections carry different marks)
 *  - no key   -> "ungraded": excluded from score and max score, with a warning
 *  - "answer any N of M" groups (Section B, pattern.optionalGroups): only the first N attempted questions,
 *    in question-number order, are evaluated; extra answers are "excluded". If fewer than N are attempted,
 *    the first unanswered ones fill the N places (0 marks, but they count towards max score).
 */

import { optionalGroupOf, type ExamPattern } from "@/config/neetPattern";
import { acceptsNumeric, parseNumericKey, parseStudentNumber } from "@/lib/numericAnswer";
import type {
  AnswerKey,
  MarkingResult,
  OptionLabel,
  QuestionOutcome,
  QuestionResult,
  StudentResponse,
  Tally,
  Test,
} from "@/lib/types";

/** True when `label` is an accepted answer for `key` (one label, or one of several the official key accepts). */
export function acceptsAnswer(key: AnswerKey, label: OptionLabel | null): boolean {
  if (label === null || key === null || key === "BONUS") return false;
  return Array.isArray(key) ? key.includes(label) : key === label;
}

/** Marks for a set of ticked options against the accepted sets; the best alternative counts. */
export function scoreMulti(
  keys: OptionLabel[][],
  ticked: OptionLabel[],
  m: { correct: number; wrong: number; partial?: boolean },
): { marks: number; full: boolean } {
  const set = [...new Set(ticked)];
  let best = m.wrong;
  for (const key of keys) {
    const onlyRight = set.every((l) => key.includes(l));
    if (onlyRight && set.length === key.length) return { marks: m.correct, full: true };
    if (onlyRight && m.partial) best = Math.max(best, set.length);
  }
  return { marks: best, full: false };
}

const emptyTally = (): Tally => ({
  score: 0,
  maxScore: 0,
  correct: 0,
  wrong: 0,
  unattempted: 0,
  bonus: 0,
  ungraded: 0,
  excluded: 0,
});

function addToTally(t: Tally, r: QuestionResult, correctMarks: number) {
  t.score += r.marks;
  if (r.outcome !== "ungraded" && r.outcome !== "excluded") t.maxScore += correctMarks;
  if (r.outcome === "correct") t.correct++;
  else if (r.outcome === "wrong") t.wrong++;
  else if (r.outcome === "unattempted") t.unattempted++;
  else if (r.outcome === "bonus") t.bonus++;
  else if (r.outcome === "ungraded") t.ungraded++;
  else t.excluded++;
}

/** Keep one response per question: the latest by answeredAt, else the last one in the array. */
function latestResponses(
  responses: StudentResponse[],
  knownIds: Set<string>,
  warnings: string[],
): Map<string, StudentResponse> {
  const byId = new Map<string, StudentResponse>();
  const unknown = new Set<string>();
  for (const r of responses) {
    if (!knownIds.has(r.questionId)) {
      unknown.add(r.questionId);
      continue;
    }
    const prev = byId.get(r.questionId);
    if (!prev) {
      byId.set(r.questionId, r);
      continue;
    }
    if (prev.answeredAt && r.answeredAt) {
      if (Date.parse(r.answeredAt) >= Date.parse(prev.answeredAt)) byId.set(r.questionId, r);
    } else {
      byId.set(r.questionId, r);
    }
  }
  for (const id of unknown) warnings.push(`Ignored response to unknown question "${id}".`);
  return byId;
}

/** An option was chosen or a number typed. */
const isAnswered = (r: StudentResponse | undefined): boolean => Boolean(r && (r.chosen !== null || (r.chosenMulti?.length ?? 0) > 0 || (r.numeric ?? "").trim() !== ""));

/** Questions not evaluated under the pattern's "answer any N" groups (see header). */
function excludedByGroups(
  test: Test,
  pattern: ExamPattern,
  latest: Map<string, StudentResponse>,
  warnings: string[],
): Set<string> {
  const excluded = new Set<string>();
  for (const g of pattern.optionalGroups ?? []) {
    const ids = new Set<string>();
    const members = test.questions
      .filter((q) => !ids.has(q.questionId) && ids.add(q.questionId) && optionalGroupOf(pattern, q.subject, q.qNo)?.id === g.id)
      .sort((a, b) => (a.qNo ?? 0) - (b.qNo ?? 0));
    const answered = members.filter((q) => isAnswered(latest.get(q.questionId)));
    const extra = answered.slice(g.evaluateFirst);
    for (const q of extra) excluded.add(q.questionId);
    if (extra.length > 0) {
      warnings.push(
        `${extra.length} answer(s) in ${g.id} not evaluated: only the first ${g.evaluateFirst} attempted questions count.`,
      );
    }
    let freePlaces = g.evaluateFirst - Math.min(answered.length, g.evaluateFirst);
    for (const q of members) {
      if (isAnswered(latest.get(q.questionId))) continue;
      if (freePlaces > 0) freePlaces--;
      else excluded.add(q.questionId);
    }
  }
  return excluded;
}

export function markTest(
  test: Test,
  responses: StudentResponse[],
  pattern: ExamPattern,
): MarkingResult {
  const warnings: string[] = [];
  const { marking } = pattern;

  if (test.patternId !== pattern.id) {
    warnings.push(`Test pattern "${test.patternId}" differs from marking pattern "${pattern.id}".`);
  }

  const seen = new Set<string>();
  for (const q of test.questions) {
    if (seen.has(q.questionId)) warnings.push(`Question "${q.questionId}" appears twice in the test.`);
    seen.add(q.questionId);
  }

  const latest = latestResponses(responses, seen, warnings);
  const excludedIds = excludedByGroups(test, pattern, latest, warnings);

  const total = emptyTally();
  const bySubject: MarkingResult["bySubject"] = {};
  const byChapter: MarkingResult["byChapter"] = {};
  const results: QuestionResult[] = [];
  let totalTimeSec = 0;

  const counted = new Set<string>();
  for (const q of test.questions) {
    if (counted.has(q.questionId)) continue; // a duplicate entry is scored once
    counted.add(q.questionId);

    const resp = latest.get(q.questionId);
    const isNumeric = q.numericKey !== undefined && q.numericKey !== null;
    const isMulti = q.multiKey !== undefined;
    const ticked = isMulti ? (resp?.chosenMulti ?? []) : [];
    const own = q.marks ?? { correct: marking.correct, wrong: marking.wrong };
    let partial = false;
    const chosen = isNumeric || isMulti ? null : (resp?.chosen ?? null);
    const typed = isNumeric ? (resp?.numeric ?? null) : null;
    const numericKey = isNumeric ? parseNumericKey(q.numericKey) : null;

    let outcome: QuestionOutcome;
    let marks: number;
    if (excludedIds.has(q.questionId)) {
      outcome = "excluded";
      marks = 0;
    } else if (q.answer === "BONUS") {
      outcome = "bonus";
      marks = q.marks ? q.marks.correct : marking.bonus;
    } else if (isNumeric) {
      if (numericKey === null) {
        outcome = "ungraded";
        marks = 0;
        warnings.push(`Question "${q.questionId}" has an unreadable numerical key; it was not graded.`);
      } else if (typed === null || typed.trim() === "") {
        outcome = "unattempted";
        marks = marking.unattempted;
      } else if (acceptsNumeric(numericKey, typed)) {
        outcome = "correct";
        marks = own.correct;
      } else {
        if (parseStudentNumber(typed) === null) warnings.push(`Answer to "${q.questionId}" is not a number; marked wrong.`);
        outcome = "wrong";
        marks = own.wrong;
      }
    } else if (isMulti && q.multiKey) {
      if (ticked.length === 0) {
        outcome = "unattempted";
        marks = marking.unattempted;
      } else {
        const s = scoreMulti(q.multiKey, ticked, own);
        outcome = s.full ? "correct" : "wrong";
        marks = s.marks;
        partial = !s.full && s.marks > 0;
      }
    } else if (q.answer === null) {
      outcome = "ungraded";
      marks = 0;
      warnings.push(`Question "${q.questionId}" has no answer key; it was not graded.`);
    } else if (chosen === null) {
      outcome = "unattempted";
      marks = marking.unattempted;
    } else if (acceptsAnswer(q.answer, chosen)) {
      outcome = "correct";
      marks = own.correct;
    } else {
      outcome = "wrong";
      marks = own.wrong;
    }

    const timeTakenSec = resp?.timeTakenSec ?? null;
    if (timeTakenSec !== null) totalTimeSec += timeTakenSec;

    const result: QuestionResult = {
      questionId: q.questionId,
      subject: q.subject,
      chapterId: q.chapterId ?? null,
      outcome,
      marks,
      chosen,
      answer: q.answer,
      timeTakenSec,
      confidence: resp?.confidence ?? null,
      // passed through for the exam-skills report; never used in scoring
      ...(resp?.marked ? { marked: true as const } : {}),
      ...(isNumeric ? { numeric: typed, numericKey: q.numericKey ?? null } : {}),
      ...(isMulti ? { chosenMulti: ticked, multiKey: q.multiKey ?? null } : {}),
      ...(partial ? { partial: true as const } : {}),
      ...(q.marks ? { marksCorrect: q.marks.correct } : {}),
    };
    results.push(result);

    addToTally(total, result, own.correct);
    addToTally((bySubject[q.subject] ??= emptyTally()), result, own.correct);
    if (result.chapterId) addToTally((byChapter[result.chapterId] ??= emptyTally()), result, own.correct);
  }

  const attempted = total.correct + total.wrong;
  const gradable = total.correct + total.wrong + total.unattempted;

  return {
    testId: test.id,
    patternId: pattern.id,
    total,
    accuracy: attempted === 0 ? 0 : total.correct / attempted,
    attemptRate: gradable === 0 ? 0 : attempted / gradable,
    totalTimeSec,
    bySubject,
    byChapter,
    questions: results,
    wrongQuestionIds: results.filter((r) => r.outcome === "wrong").map((r) => r.questionId),
    warnings,
  };
}
