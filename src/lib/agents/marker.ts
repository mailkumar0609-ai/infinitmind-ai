/**
 * Marker agent — deterministic scoring. NEVER call an LLM from here.
 *
 * Rules (from the exam pattern config):
 *  - correct  -> pattern.marking.correct     (+4 in NEET)
 *  - wrong    -> pattern.marking.wrong       (-1 in NEET)
 *  - blank    -> pattern.marking.unattempted (0)
 *  - BONUS    -> pattern.marking.bonus to everyone, whatever they answered
 *  - several accepted options (official key) -> any of them is correct
 *  - no key   -> "ungraded": excluded from score and max score, with a warning
 */

import type { ExamPattern } from "@/config/neetPattern";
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

const emptyTally = (): Tally => ({
  score: 0,
  maxScore: 0,
  correct: 0,
  wrong: 0,
  unattempted: 0,
  bonus: 0,
  ungraded: 0,
});

function addToTally(t: Tally, r: QuestionResult, correctMarks: number) {
  t.score += r.marks;
  if (r.outcome !== "ungraded") t.maxScore += correctMarks;
  if (r.outcome === "correct") t.correct++;
  else if (r.outcome === "wrong") t.wrong++;
  else if (r.outcome === "unattempted") t.unattempted++;
  else if (r.outcome === "bonus") t.bonus++;
  else t.ungraded++;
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
    const chosen = resp?.chosen ?? null;

    let outcome: QuestionOutcome;
    let marks: number;
    if (q.answer === null) {
      outcome = "ungraded";
      marks = 0;
      warnings.push(`Question "${q.questionId}" has no answer key; it was not graded.`);
    } else if (q.answer === "BONUS") {
      outcome = "bonus";
      marks = marking.bonus;
    } else if (chosen === null) {
      outcome = "unattempted";
      marks = marking.unattempted;
    } else if (acceptsAnswer(q.answer, chosen)) {
      outcome = "correct";
      marks = marking.correct;
    } else {
      outcome = "wrong";
      marks = marking.wrong;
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
    };
    results.push(result);

    addToTally(total, result, marking.correct);
    addToTally((bySubject[q.subject] ??= emptyTally()), result, marking.correct);
    if (result.chapterId) addToTally((byChapter[result.chapterId] ??= emptyTally()), result, marking.correct);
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
