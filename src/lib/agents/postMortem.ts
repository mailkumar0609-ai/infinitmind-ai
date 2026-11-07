/**
 * Mock post-mortem (pure, tested): after a full mock, the 10 mistakes worth the most marks to fix, so a 20-minute review
 * goes where marks are. Marks at stake: a wrong answer cost 5 (the +4 missed and the −1); a blank cost 4. How likely
 * the student is to get it right next time ("winnable") comes from how many students answer the question right
 * (question_stats) when known, else from the kind of mistake: careless and easy skips are the most winnable.
 *
 *   kinds  careless       wrong on a question most students get right, or the coach marked it careless
 *          time_sink      wrong after more than SINK_SEC seconds (time that could have won other marks)
 *          guess          wrong in under QUICK_SEC seconds (a blind guess: skipping it would have saved the −1)
 *          concept        wrong for lack of the idea (coach: concept gap / calculation)
 *          easy_skip      left blank although most students get it right
 */
import { QUICK_SEC, SINK_SEC } from "./examSkills";
import type { MistakeType, QuestionOutcome } from "@/lib/types";

export const POST_MORTEM_ITEMS = 10;

export type PmKind = "careless" | "time_sink" | "guess" | "concept" | "easy_skip";

export interface PmQuestion {
  questionId: string;
  chapterId: string | null;
  outcome: QuestionOutcome;
  timeTakenSec: number | null;
  mistake: MistakeType | null;
  /** share of students who answer it right (null = not enough answers yet) */
  pCorrect: number | null;
}

export interface PmItem {
  questionId: string;
  kind: PmKind;
  /** expected marks won back by fixing this one (marks at stake × winnable) */
  marks: number;
}

export interface PostMortem {
  items: PmItem[];
  /** expected marks won back if the 10 are fixed */
  winBack: number;
  /** mistakes not in the 10 (they stay in the mistake notebook and revision) */
  rest: number;
  byKind: Record<PmKind, number>;
}

const EASY = 0.6;

function kindOf(q: PmQuestion): PmKind | null {
  if (q.outcome !== "wrong" && q.outcome !== "unattempted") return null; // right, bonus, ungraded, excluded
  if (q.outcome === "unattempted") return q.pCorrect !== null && q.pCorrect >= EASY ? "easy_skip" : null;
  if (q.timeTakenSec !== null && q.timeTakenSec < QUICK_SEC) return "guess";
  if (q.timeTakenSec !== null && q.timeTakenSec > SINK_SEC) return "time_sink";
  if (q.mistake === "careless" || (q.pCorrect !== null && q.pCorrect >= EASY)) return "careless";
  return "concept";
}

/** How likely the student gets it right next time, by kind when the question's own statistics are unknown. */
const WINNABLE: Record<PmKind, number> = { careless: 0.8, easy_skip: 0.7, time_sink: 0.6, concept: 0.5, guess: 0.4 };

export function postMortem(questions: PmQuestion[], max = POST_MORTEM_ITEMS): PostMortem {
  const all: PmItem[] = [];
  for (const q of questions) {
    const kind = kindOf(q);
    if (!kind) continue;
    const stake = q.outcome === "wrong" ? 5 : 4;
    const winnable = q.pCorrect !== null ? Math.max(0.2, Math.min(0.95, (q.pCorrect + WINNABLE[kind]) / 2)) : WINNABLE[kind];
    all.push({ questionId: q.questionId, kind, marks: Math.round(stake * winnable * 10) / 10 });
  }
  all.sort((a, b) => b.marks - a.marks || a.questionId.localeCompare(b.questionId));
  const items = all.slice(0, max);
  const byKind = { careless: 0, time_sink: 0, guess: 0, concept: 0, easy_skip: 0 } as Record<PmKind, number>;
  for (const i of items) byKind[i.kind]++;
  const wrongOrBlank = questions.filter((q) => q.outcome === "wrong").length;
  return { items, winBack: Math.round(items.reduce((a, i) => a + i.marks, 0)), rest: Math.max(0, wrongOrBlank - items.filter((i) => i.kind !== "easy_skip").length), byKind };
}
