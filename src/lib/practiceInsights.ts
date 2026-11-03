import { applyLineEvent, dueAt, recall, type LineState } from "@/lib/lines";
import type { QuestionOutcome, QuestionResult } from "@/lib/types";
import type { SubjectId } from "@/config/neetPattern";

/**
 * Practice insights built only from the student's own marked attempts (deterministic code, no LLM):
 * 1. spaced revision of mistakes, 2. weakest chapters, 3. time analysis of one test.
 */

export interface AnswerEvent {
  questionId: string;
  at: string; // ISO time the attempt was submitted
  correct: boolean;
}

export interface DueMistake {
  questionId: string;
  dueAt: string;
  recall: number;
}

/** Most questions in one revision test. */
export const MAX_REVISION = 20;

/**
 * Every question the student has got wrong at least once, scheduled with the same memory model as the NCERT cards:
 * a wrong answer brings it back the next day, each later right answer pushes it further out, a slip brings it back.
 * Due = its revision date has come and it is not yet mastered. Most forgotten first.
 */
export function mistakeQueue(events: AnswerEvent[], now: Date): { due: DueMistake[]; nextDue: string | null; tracked: number } {
  const byQ = new Map<string, AnswerEvent[]>();
  for (const e of events) byQ.set(e.questionId, [...(byQ.get(e.questionId) ?? []), e]);

  const due: DueMistake[] = [];
  let nextDue: number | null = null;
  let tracked = 0;
  for (const [questionId, list] of byQ) {
    if (!list.some((e) => !e.correct)) continue;
    list.sort((a, b) => a.at.localeCompare(b.at));
    // Answers before the first mistake do not count: revision starts when the student first gets it wrong.
    const from = list.findIndex((e) => !e.correct);
    let s: LineState | undefined;
    for (const e of list.slice(from)) s = applyLineEvent(s, e.correct, new Date(e.at));
    if (!s || s.masteredAt) continue;
    tracked++;
    const d = dueAt(s);
    if (!d) continue;
    if (d.getTime() <= now.getTime()) due.push({ questionId, dueAt: d.toISOString(), recall: recall(s, now) });
    else if (nextDue === null || d.getTime() < nextDue) nextDue = d.getTime();
  }
  due.sort((a, b) => a.recall - b.recall || a.dueAt.localeCompare(b.dueAt) || a.questionId.localeCompare(b.questionId));
  return { due, nextDue: nextDue === null ? null : new Date(nextDue).toISOString(), tracked };
}

export interface ChapterScore {
  chapterId: string;
  seen: number;
  correct: number;
  accuracy: number; // 0–1, skipped counts as not known
}

/** Fewest questions seen in a chapter before it can be called weak. */
export const MIN_SEEN_FOR_WEAK = 3;
/** Chapters in one weak-chapter practice test. */
export const WEAK_CHAPTERS = 3;

const COUNTED: QuestionOutcome[] = ["correct", "wrong", "unattempted"];

/** Chapters with the lowest accuracy (at least MIN_SEEN_FOR_WEAK questions seen), weakest first. */
export function weakChapters(results: Pick<QuestionResult, "chapterId" | "outcome">[], n = WEAK_CHAPTERS): ChapterScore[] {
  const m = new Map<string, { seen: number; correct: number }>();
  for (const r of results) {
    if (!r.chapterId || !COUNTED.includes(r.outcome)) continue;
    const c = m.get(r.chapterId) ?? { seen: 0, correct: 0 };
    c.seen++;
    if (r.outcome === "correct") c.correct++;
    m.set(r.chapterId, c);
  }
  return [...m]
    .filter(([, c]) => c.seen >= MIN_SEEN_FOR_WEAK)
    .map(([chapterId, c]) => ({ chapterId, ...c, accuracy: c.correct / c.seen }))
    .filter((c) => c.accuracy < 1)
    .sort((a, b) => a.accuracy - b.accuracy || b.seen - a.seen || a.chapterId.localeCompare(b.chapterId))
    .slice(0, n);
}

/** A question that took at least this long and was still wrong: a skip candidate. */
export const SLOW_WRONG_SEC = 90;

export interface TimeAnalysis {
  bySubject: { subject: SubjectId; questions: number; totalSec: number; avgSec: number; correct: number }[];
  slowest: { n: number; sec: number; outcome: QuestionOutcome }[];
  slowWrong: { n: number; sec: number }[];
  slowWrongSec: number;
}

/** Where the time went in one test. `n` is the question number in the test. */
export function timeAnalysis(questions: (Pick<QuestionResult, "subject" | "outcome" | "timeTakenSec"> & { n: number })[]): TimeAnalysis | null {
  const timed = questions.filter((q) => (q.timeTakenSec ?? 0) > 0);
  if (timed.length === 0) return null;
  const subj = new Map<SubjectId, { questions: number; totalSec: number; correct: number }>();
  for (const q of timed) {
    const s = subj.get(q.subject) ?? { questions: 0, totalSec: 0, correct: 0 };
    s.questions++;
    s.totalSec += q.timeTakenSec ?? 0;
    if (q.outcome === "correct") s.correct++;
    subj.set(q.subject, s);
  }
  const bySubject = [...subj].map(([subject, s]) => ({ subject, ...s, avgSec: Math.round(s.totalSec / s.questions) }));
  const bySec = [...timed].sort((a, b) => (b.timeTakenSec ?? 0) - (a.timeTakenSec ?? 0) || a.n - b.n);
  return {
    bySubject,
    slowest: bySec.slice(0, 5).map((q) => ({ n: q.n, sec: q.timeTakenSec ?? 0, outcome: q.outcome })),
    slowWrong: bySec.filter((q) => q.outcome === "wrong" && (q.timeTakenSec ?? 0) >= SLOW_WRONG_SEC).map((q) => ({ n: q.n, sec: q.timeTakenSec ?? 0 })),
    slowWrongSec: bySec.filter((q) => q.outcome === "wrong" && (q.timeTakenSec ?? 0) >= SLOW_WRONG_SEC).reduce((s, q) => s + (q.timeTakenSec ?? 0), 0),
  };
}
