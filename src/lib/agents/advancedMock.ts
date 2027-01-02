/** Full JEE Advanced mock: choosing the questions of both papers and adding up the two results. Pure functions, no AI. */
import { EXAM_SUBJECTS, JEE_ADVANCED_MOCK, type AdvancedKind, type SubjectId } from "@/config/neetPattern";
import type { MarkingResult } from "@/lib/types";

export interface AdvancedQuestion {
  id: string;
  subject: SubjectId;
  chapterId: string;
  kind: AdvancedKind;
  marks: number | null;
  year: number;
}

/**
 * Question ids of both papers in printed order, or null when a section cannot be filled. Unseen questions come first, then
 * chapters not yet in this mock, then the section's marks, then papers from 2013 on.
 */
export function pickAdvancedMock(pool: AdvancedQuestion[], seen: Set<string>, rng: () => number = Math.random): string[][] | null {
  const left = pool.filter((q) => q.year <= JEE_ADVANCED_MOCK.untilYear).map((q) => ({ ...q, r: rng() }));
  const used = new Set<string>();
  const chapters = new Map<string, number>();
  const papers: string[][] = [];
  for (const sections of JEE_ADVANCED_MOCK.papers) {
    const ids: string[] = [];
    for (const subject of EXAM_SUBJECTS["jee-main"]) {
      for (const s of sections) {
        for (let i = 0; i < s.questions; i++) {
          const cost = (q: (typeof left)[number]) => (seen.has(q.id) ? 100 : 0) + 10 * (chapters.get(q.chapterId) ?? 0) + (q.marks === s.marks ? 0 : 4) + (q.year >= 2013 ? 0 : 3) + q.r;
          let best: (typeof left)[number] | null = null;
          for (const q of left) if (q.subject === subject && q.kind === s.kind && !used.has(q.id) && (!best || cost(q) < cost(best))) best = q;
          if (!best) return null;
          used.add(best.id);
          chapters.set(best.chapterId, (chapters.get(best.chapterId) ?? 0) + 1);
          ids.push(best.id);
        }
      }
    }
    papers.push(ids);
  }
  return papers;
}

export interface AdvancedTotal {
  score: number;
  maxScore: number;
  percent: number;
  subjects: { subject: SubjectId; score: number; maxScore: number; percent: number }[];
  /** Rank lists of the official qualifying rule (each subject and the total) this result reaches. */
  lists: { id: string; ok: boolean }[];
}

/** Both papers together, as IIT does: a rank list needs the least percentage in every subject and in total. */
export function advancedTotal(results: MarkingResult[]): AdvancedTotal {
  const pct = (a: number, b: number) => (b > 0 ? Math.round((a / b) * 10_000) / 100 : 0);
  const subjects = EXAM_SUBJECTS["jee-main"].map((subject) => {
    const score = results.reduce((n, r) => n + (r.bySubject[subject]?.score ?? 0), 0);
    const maxScore = results.reduce((n, r) => n + (r.bySubject[subject]?.maxScore ?? 0), 0);
    return { subject, score, maxScore, percent: pct(score, maxScore) };
  });
  const score = results.reduce((n, r) => n + r.total.score, 0);
  const maxScore = results.reduce((n, r) => n + r.total.maxScore, 0);
  const percent = pct(score, maxScore);
  return { score, maxScore, percent, subjects, lists: JEE_ADVANCED_MOCK.qualify.lists.map((l) => ({ id: l.id, ok: percent >= l.total && subjects.every((s) => s.percent >= l.subject) })) };
}

export const advancedMockTitle = (n: number, paper: number) => `JEE Advanced mock ${n} · Paper ${paper}`;
export function parseAdvancedMock(title: string): { n: number; paper: number } | null {
  const m = title.match(/^JEE Advanced mock (\d+) · Paper ([12])$/);
  return m ? { n: Number(m[1]), paper: Number(m[2]) } : null;
}
