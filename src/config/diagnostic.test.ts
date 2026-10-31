import { describe, expect, it } from "vitest";
import { DIAGNOSTIC_PATTERN, SUBJECTS, getPattern, totalQuestions } from "./neetPattern";

describe("diagnostic pattern", () => {
  it("has the same number of questions from every subject and is registered", () => {
    expect(DIAGNOSTIC_PATTERN.sections.map((s) => s.subject)).toEqual(SUBJECTS);
    expect(new Set(DIAGNOSTIC_PATTERN.sections.map((s) => s.questions)).size).toBe(1);
    expect(totalQuestions(DIAGNOSTIC_PATTERN)).toBe(40);
    expect(getPattern("diagnostic-40")).toBe(DIAGNOSTIC_PATTERN);
  });
});
