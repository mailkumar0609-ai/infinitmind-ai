/**
 * What a JEE student's own test results say, and a 7-day plan from them. Pure functions, no AI, no forecast:
 * a chapter's weight is its share of the official JEE Main questions in the app (NTA papers 2024–2026).
 */
import { JEE_ADVANCED_MAX, type SubjectId } from "@/config/neetPattern";
import type { MarkingResult, QuestionResult } from "@/lib/types";

export interface JeeAttempt {
  id: string;
  title: string;
  /** tests.exam: "jee-main" or "jee-advanced" */
  exam?: string;
  submittedAt: string;
  result: MarkingResult;
}

export interface JeeChapter {
  id: string;
  subject: SubjectId;
  name: string;
  /** Official JEE Main questions of this chapter in the app. */
  available: number;
}

/** Below this share of answered questions an attempt was only opened, so its blanks say nothing about the student. */
const SERIOUS_ATTEMPT = 0.3;
/** Without results a chapter counts as half known, with the weight of this many questions. */
const PRIOR_QUESTIONS = 2;
/** A full JEE Main paper for the average: the shared papers have 61–90 usable questions, the built mock 75. */
const FULL_PAPER_QUESTIONS = 60;
export const JEE_MIN_SEEN = 3;

export const isFullJeeMain = (a: JeeAttempt): boolean =>
  a.result.patternId.startsWith("jee-main") && a.result.questions.length >= FULL_PAPER_QUESTIONS && a.result.total.maxScore > 0;

/** One full JEE Advanced paper (48 to 54 questions on one subject mix), not a chapter test. */
export const isFullAdvanced = (a: JeeAttempt): boolean => a.exam === "jee-advanced" && a.result.questions.length >= 40 && a.result.total.maxScore > 0;

export interface ChapterStat extends JeeChapter {
  seen: number;
  /** Full answers count 1, partly right ones 0.5. */
  right: number;
  /** right / seen; null when nothing was seen. */
  accuracy: number | null;
}

/** The newest result of every question (a retaken paper replaces the older one). */
function latestQuestions(attempts: JeeAttempt[]): QuestionResult[] {
  const out = new Map<string, QuestionResult>();
  for (const a of [...attempts].sort((x, y) => x.submittedAt.localeCompare(y.submittedAt))) {
    const serious = a.result.attemptRate >= SERIOUS_ATTEMPT;
    for (const q of a.result.questions) {
      if (q.outcome === "correct" || q.outcome === "wrong" || (q.outcome === "unattempted" && serious)) out.set(q.questionId, q);
    }
  }
  return [...out.values()];
}

export function chapterStats(attempts: JeeAttempt[], chapters: JeeChapter[]): ChapterStat[] {
  const seen = new Map<string, { seen: number; right: number }>();
  for (const q of latestQuestions(attempts)) {
    if (!q.chapterId) continue;
    const s = seen.get(q.chapterId) ?? { seen: 0, right: 0 };
    s.seen++;
    s.right += q.outcome === "correct" ? 1 : q.partial ? 0.5 : 0;
    seen.set(q.chapterId, s);
  }
  return chapters
    .filter((c) => c.available > 0)
    .map((c) => {
      const s = seen.get(c.id) ?? { seen: 0, right: 0 };
      return { ...c, ...s, accuracy: s.seen ? s.right / s.seen : null };
    });
}

/** Weight × what is still missing: a chapter asked often and answered badly comes first. */
export const chapterPriority = (c: ChapterStat): number => c.available * (1 - (c.right + PRIOR_QUESTIONS / 2) / (c.seen + PRIOR_QUESTIONS));

export interface JeePlanDay {
  day: number;
  kind: "chapters" | "paper";
  chapters: ChapterStat[];
}

/** Six days with one chapter of each subject, then a full paper. */
export function jeePlan(stats: ChapterStat[], subjects: SubjectId[]): JeePlanDay[] {
  const ranked = subjects.map((s) =>
    stats.filter((c) => c.subject === s).sort((a, b) => chapterPriority(b) - chapterPriority(a) || a.id.localeCompare(b.id)),
  );
  const days: JeePlanDay[] = Array.from({ length: 6 }, (_, d) => ({
    day: d + 1,
    kind: "chapters" as const,
    chapters: ranked.flatMap((r) => (r[d] ? [r[d]] : [])),
  }));
  return [...days.filter((d) => d.chapters.length > 0), { day: 7, kind: "paper", chapters: [] }];
}

export function weakestChapters(stats: ChapterStat[], n = 5): ChapterStat[] {
  return stats
    .filter((c) => c.seen >= JEE_MIN_SEEN && c.accuracy! < 0.75)
    .sort((a, b) => a.accuracy! - b.accuracy! || b.available - a.available)
    .slice(0, n);
}

export interface JeeSummary {
  recent: { id: string; title: string; submittedAt: string; score: number; maxScore: number }[];
  subjects: { subject: SubjectId; score: number; maxScore: number; seenChapters: number; chapters: number }[];
  /** Average of the last three full JEE Main papers, scaled to 300; null before the first one. */
  mainAverage: { score: number; papers: number } | null;
  /** Average of the last four full JEE Advanced papers (two exam days), scaled to 360. */
  advancedAverage: { score: number; papers: number } | null;
}

export function jeeSummary(attempts: JeeAttempt[], stats: ChapterStat[], subjects: SubjectId[]): JeeSummary {
  const newest = [...attempts].sort((a, b) => b.submittedAt.localeCompare(a.submittedAt));
  const last = newest.slice(0, 5);
  const full = newest.filter(isFullJeeMain).slice(0, 3);
  const adv = newest.filter(isFullAdvanced).slice(0, 4);
  return {
    recent: newest.slice(0, 8).map((a) => ({ id: a.id, title: a.title, submittedAt: a.submittedAt, score: a.result.total.score, maxScore: a.result.total.maxScore })),
    subjects: subjects.map((subject) => {
      const mine = stats.filter((c) => c.subject === subject);
      return {
        subject,
        score: last.reduce((n, a) => n + (a.result.bySubject[subject]?.score ?? 0), 0),
        maxScore: last.reduce((n, a) => n + (a.result.bySubject[subject]?.maxScore ?? 0), 0),
        seenChapters: mine.filter((c) => c.seen > 0).length,
        chapters: mine.length,
      };
    }),
    mainAverage: full.length
      ? { score: Math.round((full.reduce((n, a) => n + a.result.total.score / a.result.total.maxScore, 0) / full.length) * 300), papers: full.length }
      : null,
    advancedAverage: adv.length ? { score: Math.round((adv.reduce((n, a) => n + a.result.total.score / a.result.total.maxScore, 0) / adv.length) * JEE_ADVANCED_MAX), papers: adv.length } : null,
  };
}

/** Chapters called high-probability per subject. In 2026 the 8 most asked of 2024–25 brought 40% (Physics) to 57% (Chemistry) of the questions. */
export const HIGH_PROBABILITY_CHAPTERS = 8;

export interface ChapterChance extends ChapterStat {
  /** Questions of this chapter in an average paper: its share of the subject's official questions × the section's length. */
  perPaper: number;
  high: boolean;
}

/** Chapters of one subject, most asked first. */
export function chapterChances(stats: ChapterStat[], subject: SubjectId, sectionQuestions: number): ChapterChance[] {
  const mine = stats.filter((c) => c.subject === subject).sort((a, b) => b.available - a.available || a.id.localeCompare(b.id));
  const total = mine.reduce((n, c) => n + c.available, 0);
  return mine.map((c, i) => ({ ...c, perPaper: Math.round((c.available / total) * sectionQuestions * 10) / 10, high: i < HIGH_PROBABILITY_CHAPTERS }));
}
