import { SURE } from "@/config/journey";
import type { MistakeType, QuestionResult } from "@/lib/types";

/**
 * "Rescue my marks" (pure): the marks still lost in the student's own tests, by reason. A question counts by its latest
 * answer only, so answering it right later takes its marks off the list.
 */
export type RescueKind = "sure" | "slip" | "gap" | "blank";
export const RESCUE_KINDS: RescueKind[] = ["sure", "slip", "gap", "blank"];
export const RESCUE_DAYS = 90;
export const RESCUE_SIZE = 5;
/** A question comes back only after this long: right after seeing the answer it would prove nothing. */
export const RESCUE_WAIT_HOURS = 20;
/** Blanks count only from tests the student really worked on. */
export const MIN_ATTEMPT_RATE = 0.3;
const FULL_MARKS = 4;

export interface DoneTest {
  at: string;
  attemptRate: number;
  questions: QuestionResult[];
  /** the Coach's reason per wrong question */
  why: Map<string, MistakeType>;
}
export interface Lost {
  questionId: string;
  chapterId: string | null;
  marks: number;
  at: string;
}
export interface RescueGroup {
  kind: RescueKind;
  marks: number;
  questions: number;
  /** chapters with the most lost marks, at most two */
  chapters: string[];
  /** questions that can be played now, most marks first */
  ready: string[];
}
export interface Rescue {
  total: number;
  rescued: number;
  groups: RescueGroup[];
}

export function kindOf(q: QuestionResult, why: MistakeType | undefined): RescueKind | null {
  if (q.outcome === "unattempted") return "blank";
  if (q.outcome !== "wrong") return null;
  if ((q.confidence ?? 0) >= SURE - 0.01) return "sure";
  return why === "careless" || why === "guessing-loss" || why === "calculation" ? "slip" : "gap";
}

export function rescueFrom(tests: DoneTest[], now: Date): Rescue {
  const lost = new Map<string, Lost & { kind: RescueKind }>();
  let rescued = 0;
  for (const test of [...tests].sort((a, b) => a.at.localeCompare(b.at))) {
    for (const q of test.questions) {
      const before = lost.get(q.questionId);
      if (q.outcome === "correct") {
        if (before) rescued += before.marks;
        lost.delete(q.questionId);
        continue;
      }
      const kind = kindOf(q, test.why.get(q.questionId));
      if (!kind || (kind === "blank" && test.attemptRate < MIN_ATTEMPT_RATE && !before)) continue;
      lost.set(q.questionId, { questionId: q.questionId, chapterId: q.chapterId, marks: (q.marksCorrect ?? FULL_MARKS) - q.marks, at: test.at, kind });
    }
  }
  const all = [...lost.values()];
  const readyBefore = now.getTime() - RESCUE_WAIT_HOURS * 3_600_000;
  const groups = RESCUE_KINDS.map((kind): RescueGroup => {
    const list = all.filter((x) => x.kind === kind);
    const by = new Map<string, number>();
    for (const x of list) if (x.chapterId) by.set(x.chapterId, (by.get(x.chapterId) ?? 0) + x.marks);
    return {
      kind,
      marks: list.reduce((s, x) => s + x.marks, 0),
      questions: list.length,
      chapters: [...by].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 2).map((x) => x[0]),
      ready: list.filter((x) => Date.parse(x.at) <= readyBefore).sort((a, b) => b.marks - a.marks || a.at.localeCompare(b.at) || a.questionId.localeCompare(b.questionId)).map((x) => x.questionId),
    };
  }).filter((g) => g.questions > 0);
  return { total: groups.reduce((s, g) => s + g.marks, 0), rescued, groups };
}
