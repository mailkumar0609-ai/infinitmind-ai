import { describe, expect, it } from "vitest";
import { chapterWeightsFromForecast, predictScore } from "./predictor";
import type { MarkingResult, QuestionOutcome, QuestionResult } from "@/lib/types";

function result(spec: [string, QuestionOutcome, number][]): MarkingResult {
  const questions: QuestionResult[] = spec.flatMap(([chapterId, outcome, n], k) =>
    Array.from({ length: n }, (_, i) => ({
      questionId: `${chapterId}-${k}-${i}`,
      subject: "botany" as const,
      chapterId,
      outcome,
      marks: 0,
      chosen: null,
      answer: "A" as const,
      timeTakenSec: 40,
      confidence: null,
    })),
  );
  return { questions } as unknown as MarkingResult;
}

const weights = new Map([
  ["a", 45],
  ["b", 45],
]);

describe("predictScore", () => {
  it("says when there is not enough data", () => {
    const p = predictScore([result([["a", "correct", 10]])], weights);
    expect(p.enoughData).toBe(false);
    expect(p.score).toBeNull();
  });

  it("predicts near 360 for a student who gets everything right", () => {
    const p = predictScore([result([["a", "correct", 50], ["b", "correct", 50]])], weights);
    expect(p.enoughData).toBe(true);
    expect(p.score).toBeGreaterThanOrEqual(330);
    expect(p.high).toBeLessThanOrEqual(360);
    expect(p.low!).toBeLessThan(p.score!);
  });

  it("weights chapters by the forecast and points to where the marks are", () => {
    // strong in a (90%), weak in b (40%), everything answered
    const r = result([
      ["a", "correct", 45],
      ["a", "wrong", 5],
      ["b", "correct", 20],
      ["b", "wrong", 30],
    ]);
    const p = predictScore([r], weights);
    // a ≈ 0.894 → 45×(4·0.894−0.106) ≈ 156 ; b ≈ 0.427 → 45×(4·0.427−0.573) ≈ 51 ; total ≈ 207
    expect(p.score).toBeGreaterThanOrEqual(195);
    expect(p.score).toBeLessThanOrEqual(215);
    expect(p.gains[0].chapterId).toBe("b");
    expect(p.gains.find((g) => g.chapterId === "a")).toBeUndefined(); // already above 85%
    const heavyB = predictScore([r], new Map([["a", 10], ["b", 80]]));
    expect(heavyB.score!).toBeLessThan(p.score!);
  });

  it("lowers the estimate when the student leaves many questions blank", () => {
    const all = predictScore([result([["a", "correct", 40], ["b", "correct", 40]])], weights);
    const half = predictScore([result([["a", "correct", 40], ["b", "correct", 40], ["a", "unattempted", 80]])], weights);
    expect(half.attemptRate).toBeCloseTo(0.5);
    expect(half.score!).toBeLessThan(all.score! * 0.6);
  });
});

describe("chapterWeightsFromForecast", () => {
  it("sums expected questions per chapter", () => {
    const w = chapterWeightsFromForecast(
      [
        { conceptId: "x1", expectedQuestions: 1.5 },
        { conceptId: "x2", expectedQuestions: 0.5 },
        { conceptId: "y1", expectedQuestions: 2 },
        { conceptId: "z", expectedQuestions: 3 }, // unknown concept
      ],
      new Map([
        ["x1", "a"],
        ["x2", "a"],
        ["y1", "b"],
      ]),
    );
    expect(w).toEqual(new Map([["a", 2], ["b", 2]]));
  });
});
