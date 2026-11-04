import { describe, expect, it } from "vitest";
import { latexToPlain, symbolicOptions } from "./symbolic";

const o = (...t: string[]) => t.map((text, i) => ({ label: "ABCD"[i], text }));

describe("symbolicOptions", () => {
  it("turns symbol options into coefficients", () => {
    expect(latexToPlain("\\frac{3F}{8}")).toBe("3F/8");
    expect(symbolicOptions(o("F/2", "2F", "3F/8", "\\sqrt{2}F"), "the force is F.")?.values).toEqual({ A: 0.5, B: 2, C: 0.375, D: Math.SQRT2 });
  });
  it("ignores units, word options and symbols not in the question", () => {
    expect(symbolicOptions(o("2 F", "4 F"), "capacitance F")).toBeNull();
    expect(symbolicOptions(o("I only", "II only"), "statements I and II")).toBeNull();
    expect(symbolicOptions(o("A and C only", "B only"), "which are correct")).toBeNull();
    expect(symbolicOptions(o("F/2", "F/4"), "the force is P")).toBeNull();
  });
});
