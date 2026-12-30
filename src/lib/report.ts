/**
 * Report-card helpers. Pure functions only (no DB, no LLM): they turn database rows into the Marker's input,
 * and the Marker's MarkingResult into the tables the report card shows.
 */
import type { ExamPattern, SubjectId } from "@/config/neetPattern";
import type { AnswerKey, MarkingResult, OptionLabel, StudentResponse, Tally, Test } from "@/lib/types";

/** Bump when the stored report shape or marking inputs change, so old reports can be re-marked if needed. */
export const MARKER_VERSION = "s10-v2"; // v2: multi-option keys, disputed keys not counted

export interface KeyRow {
  questionId: string;
  subject: SubjectId;
  chapterId: string | null;
  answer: string | null;
  qNo?: number | null;
  /** questions.key_status: 'disputed' keys are not used for marking (rule 5: never guess a key). */
  keyStatus?: string | null;
  /** questions.answer_numeric: key of a numerical-value question (JEE Main). */
  answerNumeric?: string | null;
  /** JEE Advanced: one-or-more-correct question, its official key, and the marks printed for its section. */
  multiCorrect?: boolean;
  answerMulti?: string | null;
  marksCorrect?: number | null;
  marksWrong?: number | null;
  marksPartial?: boolean;
}

export interface ResponseRow {
  question_id: string;
  chosen: string | null;
  time_taken_sec: number | null;
  confidence: number | null;
  answered_at: string | null;
  marked_for_review?: boolean | null;
  numeric_answer?: string | null;
  chosen_multi?: string | null;
}

const LABELS = new Set(["A", "B", "C", "D"]);

/**
 * DB answer text -> Marker key. "A" -> "A"; "A,C" (official key accepts both) -> ["A","C"]; "BONUS";
 * anything else -> null ("no key"), so the Marker leaves the question ungraded.
 */
export function toAnswerKey(v: string | null | undefined): AnswerKey {
  if (v === "BONUS") return "BONUS";
  if (!v) return null;
  const parts = [...new Set(v.split(",").map((x) => x.trim()))];
  if (parts.length === 0 || !parts.every((x) => LABELS.has(x))) return null;
  const labels = (parts as OptionLabel[]).sort();
  return labels.length === 1 ? labels[0] : labels;
}

/** "A,C" -> ["A","C"]; anything unexpected -> []. */
export function toLabels(v: string | null | undefined): OptionLabel[] {
  const parts = v ? [...new Set(v.split(","))] : [];
  return parts.every((x) => LABELS.has(x)) ? (parts as OptionLabel[]).sort() : [];
}

/** Official one-or-more-correct key: "A,D|D" -> [["A","D"],["D"]]; null when missing or unreadable. */
export function toMultiKey(v: string | null | undefined): OptionLabel[][] | null {
  if (!v) return null;
  const sets = v.split("|").map(toLabels);
  return sets.every((x) => x.length > 0) ? sets : null;
}

/** "A, D" or "A, D or D". */
export const formatMultiKey = (k: OptionLabel[][], or = "or"): string => k.map((x) => x.join(", ")).join(` ${or} `);

/** How a key is shown to the student: "B", "A or C". */
export const formatKey = (k: AnswerKey, or = "or"): string =>
  k === null ? "" : Array.isArray(k) ? k.join(` ${or} `) : k;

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
      answer: k.keyStatus === "disputed" ? null : toAnswerKey(k.answer),
      qNo: k.qNo ?? null,
      ...(k.answerNumeric ? { numericKey: k.keyStatus === "disputed" ? null : k.answerNumeric } : {}),
      ...(k.multiCorrect && k.answer !== "BONUS" ? { multiKey: k.keyStatus === "disputed" ? null : toMultiKey(k.answerMulti) } : {}),
      ...(k.marksCorrect != null && k.marksWrong != null
        ? { marks: { correct: k.marksCorrect, wrong: k.marksWrong, ...(k.marksPartial ? { partial: true } : {}) } }
        : {}),
    })),
  };
  const responses: StudentResponse[] = rows.map((r) => ({
    questionId: r.question_id,
    chosen: r.chosen && LABELS.has(r.chosen) ? (r.chosen as OptionLabel) : null,
    ...(r.time_taken_sec != null ? { timeTakenSec: r.time_taken_sec } : {}),
    ...(r.confidence != null ? { confidence: r.confidence } : {}),
    ...(r.answered_at ? { answeredAt: r.answered_at } : {}),
    ...(r.marked_for_review ? { marked: true } : {}),
    ...(r.numeric_answer ? { numeric: r.numeric_answer } : {}),
    ...(r.chosen_multi ? { chosenMulti: toLabels(r.chosen_multi) } : {}),
  }));
  return { test, responses };
}

/** Questions in a tally, not counting Section B questions that were not evaluated. */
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
export const negativeMarksLost = (r: MarkingResult, p: ExamPattern) => r.questions.some((q) => q.marksCorrect !== undefined)
    ? r.questions.reduce((n, q) => n + Math.max(0, -q.marks), 0) // JEE Advanced: every question has its own marks
    : r.total.wrong * Math.abs(p.marking.wrong);

/** Marks left on the table: wrong + skipped questions × marks for a correct answer. */
export const marksMissed = (r: MarkingResult, p: ExamPattern) =>
  r.questions.some((q) => q.marksCorrect !== undefined)
    ? r.total.maxScore - r.total.score
    : (r.total.wrong + r.total.unattempted) * p.marking.correct + negativeMarksLost(r, p);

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

/** A question→NCERT passage link below this score is shown as a section reference only, not as the passage. */
export const NCERT_PASSAGE_MIN_SCORE = 0.12;

export interface PassageLink {
  rank: number;
  score: number | null;
  linkedBy?: string | null;
}

/**
 * Links worth showing as full passages: human links and the passage a generated question was written from
 * always, automatic ones above the threshold; best first.
 */
export function passagesToShow<T extends PassageLink>(links: T[], max = 2): T[] {
  return links
    .filter((l) => l.linkedBy === "human" || l.linkedBy === "generator" || (l.score ?? 0) >= NCERT_PASSAGE_MIN_SCORE)
    .sort((a, b) => a.rank - b.rank)
    .slice(0, max);
}

/** Split text into plain and highlighted parts for the words of a search query (4+ letters, any case). */
export function highlight(text: string, query: string): { text: string; hit: boolean }[] {
  // crude stemming: compare on the first 6 letters, so "replication" also marks "replicates"
  const words = [...new Set((query.toLowerCase().match(/[a-z0-9]{4,}/g) ?? []).map((w) => w.slice(0, 6)))];
  if (words.length === 0) return [{ text, hit: false }];
  const re = new RegExp(`\\b(${words.join("|")})[a-z]*`, "gi");
  const out: { text: string; hit: boolean }[] = [];
  let last = 0;
  for (const m of text.matchAll(re)) {
    if (m.index! > last) out.push({ text: text.slice(last, m.index), hit: false });
    out.push({ text: m[0], hit: true });
    last = m.index! + m[0].length;
  }
  if (last < text.length) out.push({ text: text.slice(last), hit: false });
  return out;
}
