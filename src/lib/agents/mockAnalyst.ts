/**
 * Mock Analyst — reads the student's recent full mocks and writes exam-day rules for them.
 *
 * Looks at how marks are lost in a real paper, per subject group: negative marks from wrong answers, quick guesses
 * that were wrong, questions left blank, and time spent compared with marks earned. Each rule fires only on clear
 * evidence (thresholds below) so the advice is never noise. Deterministic, no LLM; never changes any marks.
 */
import { groupOf, type SubjectGroup } from "@/config/neetPattern";
import type { MarkingResult } from "@/lib/types";

export const GUESS_SECONDS = 20;
export const MIN_ATTEMPTED = 15;
export const NEGATIVE_RULE_WRONG_SHARE = 0.4;
export const MIN_GUESSES = 4;
export const BLANK_RULE = 10;
export const TIME_SINK_GAP = 0.12;

export type MockRule =
  | { kind: "skip_unsure"; subject: SubjectGroup; wrong: number; negative: number }
  | { kind: "slow_down_guesses"; subject: SubjectGroup; guesses: number }
  | { kind: "time_sink"; subject: SubjectGroup; timePct: number; marksPct: number }
  | { kind: "finish_paper"; blank: number };

interface Agg {
  attempted: number;
  wrong: number;
  guessesWrong: number;
  timeSec: number;
  marks: number;
}

/** Rules from the latest full mocks (pass at most the last 3). Order: biggest marks impact first. */
export function analyseMocks(mocks: MarkingResult[]): MockRule[] {
  if (mocks.length === 0) return [];
  const by: Record<SubjectGroup, Agg> = {
    physics: { attempted: 0, wrong: 0, guessesWrong: 0, timeSec: 0, marks: 0 },
    chemistry: { attempted: 0, wrong: 0, guessesWrong: 0, timeSec: 0, marks: 0 },
    biology: { attempted: 0, wrong: 0, guessesWrong: 0, timeSec: 0, marks: 0 },
  };
  let blank = 0;
  for (const m of mocks) {
    for (const q of m.questions) {
      const a = by[groupOf(q.subject)];
      a.timeSec += q.timeTakenSec ?? 0;
      if (q.outcome === "correct" || q.outcome === "wrong") {
        a.attempted++;
        a.marks += Math.max(0, q.marks);
      }
      if (q.outcome === "wrong") {
        a.wrong++;
        if (q.timeTakenSec !== null && q.timeTakenSec < GUESS_SECONDS) a.guessesWrong++;
      }
      if (q.outcome === "unattempted") blank++;
    }
  }
  const n = mocks.length;
  const totalTime = Object.values(by).reduce((s, a) => s + a.timeSec, 0);
  const totalMarks = Object.values(by).reduce((s, a) => s + a.marks, 0);
  const rules: { rule: MockRule; impact: number }[] = [];
  for (const subject of Object.keys(by) as SubjectGroup[]) {
    const a = by[subject];
    if (a.attempted >= MIN_ATTEMPTED * n && a.wrong / a.attempted >= NEGATIVE_RULE_WRONG_SHARE) {
      const wrong = Math.round(a.wrong / n);
      rules.push({ rule: { kind: "skip_unsure", subject, wrong, negative: wrong }, impact: wrong });
    }
    const guesses = Math.round(a.guessesWrong / n);
    if (guesses >= MIN_GUESSES) rules.push({ rule: { kind: "slow_down_guesses", subject, guesses }, impact: guesses * 5 });
    if (totalTime > 0 && totalMarks > 0) {
      const timePct = a.timeSec / totalTime;
      const marksPct = a.marks / totalMarks;
      if (timePct - marksPct >= TIME_SINK_GAP) {
        rules.push({ rule: { kind: "time_sink", subject, timePct: Math.round(100 * timePct), marksPct: Math.round(100 * marksPct) }, impact: 100 * (timePct - marksPct) });
      }
    }
  }
  const avgBlank = Math.round(blank / n);
  if (avgBlank >= BLANK_RULE) rules.push({ rule: { kind: "finish_paper", blank: avgBlank }, impact: avgBlank * 2 });
  return rules.sort((x, y) => y.impact - x.impact).map((r) => r.rule);
}

/** i18n key and vars for a rule (keys mr_*). */
export function ruleMessage(r: MockRule): { key: string; vars: Record<string, string | number> } {
  switch (r.kind) {
    case "skip_unsure":
      return { key: `mr_skip_${r.subject}`, vars: { w: r.wrong, n: r.negative } };
    case "slow_down_guesses":
      return { key: `mr_guess_${r.subject}`, vars: { g: r.guesses } };
    case "time_sink":
      return { key: `mr_time_${r.subject}`, vars: { tp: r.timePct, mp: r.marksPct } };
    case "finish_paper":
      return { key: "mr_finish", vars: { b: r.blank } };
  }
}
