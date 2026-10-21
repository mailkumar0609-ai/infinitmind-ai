import { describe, expect, it } from "vitest";
import { markTest } from "@/lib/agents/marker";
import { BIOLOGY_PYQ_PATTERN } from "@/config/neetPattern";
import type { StudentResponse, Test } from "@/lib/types";
import {
  buildCoachReport,
  DEFAULT_MASTERY,
  diagnoseMistakes,
  learningRate,
  mainConcepts,
  updateMastery,
  weeklyPlan,
  type QuestionConcept,
} from "./coach";

// 8 questions, key "A"; q1–q4 concept c1, q5–q8 concept c2.
const test: Test = {
  id: "t",
  patternId: BIOLOGY_PYQ_PATTERN.id,
  questions: Array.from({ length: 8 }, (_, i) => ({ questionId: `q${i + 1}`, subject: "botany" as const, answer: "A" as const, chapterId: "ch" })),
};
const links: QuestionConcept[] = test.questions.map((q, i) => ({ questionId: q.questionId, conceptId: i < 4 ? "c1" : "c2", weight: 1 }));
const resp = (rows: [string, "A" | "B" | null, number][]): StudentResponse[] =>
  rows.map(([questionId, chosen, timeTakenSec]) => ({ questionId, chosen, timeTakenSec }));
const marking = { correctMarks: 4, wrongMarks: -1 };

describe("diagnoseMistakes", () => {
  it("separates guesses, careless slips and concept gaps", () => {
    const r = markTest(test, resp([["q1", "B", 8], ["q2", "B", 60], ["q5", "B", 60], ["q6", "A", 40]]), BIOLOGY_PYQ_PATTERN);
    const prior = new Map([["c1", { mastery: 0.8, attempts: 5 }]]);
    const d = diagnoseMistakes(r, { ...marking, timedOut: false, conceptOf: mainConcepts(links), priorMastery: prior });
    expect(d).toEqual([
      { questionId: "q1", type: "guessing-loss", marksLost: 5 },
      { questionId: "q2", type: "careless", marksLost: 5 },
      { questionId: "q5", type: "concept-gap", marksLost: 5 },
    ]);
  });

  it("counts blanks at the end as time pressure only when the time ran out", () => {
    const r = markTest(test, resp([["q1", "A", 50], ["q2", "A", 50]]), BIOLOGY_PYQ_PATTERN);
    const base = { ...marking, conceptOf: new Map(), priorMastery: new Map() };
    expect(diagnoseMistakes(r, { ...base, timedOut: false })).toEqual([]);
    expect(diagnoseMistakes(r, { ...base, timedOut: true }).map((d) => d.questionId)).toEqual(["q7", "q8"]);
  });
});

describe("updateMastery", () => {
  it("moves towards 1 when right and 0 when wrong, ignoring blanks", () => {
    const r = markTest(test, resp([["q1", "A", 30], ["q2", "A", 30], ["q5", "B", 30]]), BIOLOGY_PYQ_PATTERN);
    const m = updateMastery(r, links, new Map());
    expect(m.get("c1")!.mastery).toBeGreaterThan(DEFAULT_MASTERY);
    expect(m.get("c1")!.attempts).toBe(2);
    expect(m.get("c2")!.mastery).toBeLessThan(DEFAULT_MASTERY);
    expect(m.get("c2")!.attempts).toBe(1);
    // first step: 0.3 + 0.4 * (1 - 0.3) = 0.58
    expect(updateMastery(markTest(test, resp([["q1", "A", 30]]), BIOLOGY_PYQ_PATTERN), links, new Map()).get("c1")!.mastery).toBe(0.58);
  });

  it("counts quick guesses only a quarter as much, and not as an attempt", () => {
    const guessed = updateMastery(markTest(test, resp([["q1", "B", 5]]), BIOLOGY_PYQ_PATTERN), links, new Map()).get("c1")!;
    // 0.3 + 0.4 * 0.25 * (0 - 0.3) = 0.27
    expect(guessed).toEqual({ mastery: 0.27, attempts: 0 });
    const real = updateMastery(markTest(test, resp([["q1", "B", 40]]), BIOLOGY_PYQ_PATTERN), links, new Map()).get("c1")!;
    expect(real).toEqual({ mastery: 0.18, attempts: 1 });
  });

  it("takes smaller steps as evidence grows, never below 0.1", () => {
    expect(learningRate(0)).toBe(0.4);
    expect(learningRate(5)).toBe(0.2);
    expect(learningRate(100)).toBe(0.1);
  });
});

describe("weeklyPlan", () => {
  const concepts = [
    { id: "a", chapterId: "x", name: "A", probability: 0.9 },
    { id: "b", chapterId: "x", name: "B", probability: 0.8 },
    { id: "c", chapterId: "x", name: "C", probability: 0.85 },
    { id: "d", chapterId: "y", name: "D", probability: 0.5 },
    { id: "e", chapterId: "z", name: "E", probability: 0 },
  ];

  it("ranks by forecast × weakness, at most 2 per chapter, ends with a mock", () => {
    const plan = weeklyPlan(concepts, new Map([["a", { mastery: 0.95, attempts: 9 }]]), 2, 6);
    expect(plan.flatMap((d) => d.items.map((i) => i.conceptId))).toEqual(["c", "b", "d"]);
    expect(plan.at(-1)).toEqual({ day: 3, kind: "mock", items: [] });
  });
});

describe("buildCoachReport", () => {
  it("diagnoses with the mastery from BEFORE this test, and can skip the mastery update", () => {
    const r = markTest(test, resp([["q1", "B", 60]]), BIOLOGY_PYQ_PATTERN);
    const prior = new Map([["c1", { mastery: 0.75, attempts: 3 }]]);
    const a = buildCoachReport(r, links, prior, { ...marking, timedOut: false, applyMastery: true });
    expect(a.report.diagnoses[0].type).toBe("careless");
    expect(a.report.summary).toEqual([{ type: "careless", count: 1, marksLost: 5 }]);
    expect(a.report.conceptChanges).toEqual([{ conceptId: "c1", before: 0.75, after: a.mastery.get("c1")!.mastery }]);
    const b = buildCoachReport(r, links, prior, { ...marking, timedOut: false, applyMastery: false });
    expect(b.mastery).toBe(prior);
    expect(b.report.conceptChanges).toEqual([]);
  });
});
