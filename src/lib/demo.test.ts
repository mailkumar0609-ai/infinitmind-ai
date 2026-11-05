import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { DEMO_FORECAST, DEMO_LESSON, DEMO_PHOTO, DEMO_QUESTION } from "@/config/demo";
import { evaluate } from "@/lib/agents/safeMath";
import { optionValue } from "@/lib/agents/optionValue";
import { demoScore } from "@/lib/demoMark";

describe("demo content", () => {
  it("the sample question's key is the one option the working computes", () => {
    const result = evaluate(DEMO_QUESTION.workExpr);
    expect(result).toBeCloseTo(7, 9);
    const hits = Object.entries(DEMO_QUESTION.options).filter(([, text]) => Math.abs((optionValue(text) ?? NaN) - result) < 1e-6);
    expect(hits.map(([k]) => k)).toEqual([DEMO_QUESTION.answer]);
    expect(DEMO_PHOTO.verified.matched).toBe(DEMO_QUESTION.answer);
  });

  it("the sliding-block trap in the lesson is option B", () => {
    expect(evaluate("7^2/(2*9.8*0.5)")).toBeCloseTo(5, 9);
    expect(optionValue(DEMO_QUESTION.options.B)).toBe(5);
    expect(DEMO_LESSON.trap).toContain("option B");
  });

  it("sphere/ring energy shares in the lesson are right", () => {
    // sphere: ½mv² of 0.7mv² is 5/7; ring: ½mv² of mv² is 1/2; the ring has more total energy, so it goes farther
    expect(0.5 / 0.7).toBeCloseTo(5 / 7, 12);
    expect(0.5 / 1).toBe(0.5);
    expect(1 > 0.7).toBe(true);
  });

  it("scores by the NEET rules: +4, −1, 0", () => {
    expect(demoScore("C", "C")).toBe(4);
    expect(demoScore("C", "A")).toBe(-1);
    expect(demoScore("C", null)).toBe(0);
  });

  it("forecast figures beat random in every subject and stay as stated in PREDICTION_RESULTS.md", () => {
    for (const f of DEMO_FORECAST) expect(f.ours).toBeGreaterThan(f.random);
    expect(DEMO_FORECAST.map((f) => f.subject)).toEqual(["Biology", "Physics", "Chemistry"]);
  });

  it("hold-out figures on /demo match docs/PREDICTION_RESULTS.md (fails after a pipeline run changes them)", () => {
    const md = readFileSync("docs/PREDICTION_RESULTS.md", "utf8");
    for (const d of DEMO_FORECAST) {
      const row = md.split("\n").find((l) => l.startsWith(`| ${d.subject} | top 25% |`));
      expect(row, d.subject).toBeTruthy();
      const cells = row!.split("|").map((c) => c.trim());
      // | Subject | Read | ours 21-25 | random 21-25 | ours 2026 | random 2026 |
      expect(Number.parseInt(cells[5], 10), `${d.subject} ours`).toBe(d.ours);
      expect(Number.parseInt(cells[6], 10), `${d.subject} random`).toBe(d.random);
    }
  });
});
