import { describe, expect, it } from "vitest";
import { JEE_MAIN_PATTERN } from "@/config/neetPattern";
import { markTest } from "@/lib/agents/marker";
import { NUMERIC_INPUT, answeredCount, paletteStatus } from "@/lib/player";
import { toMarkingInput } from "@/lib/report";
import { parseOnboarding } from "@/lib/validation/profile";

const NOW = new Date("2026-12-30");
function form(o: Record<string, string>) {
  const fd = new FormData();
  for (const [k, v] of Object.entries(o)) fd.set(k, v);
  return fd;
}
const base = { displayName: "Ravi", preferredLanguage: "en", studyStage: "class12", targetYear: "2027", age: "adult", privacy: "on" };

describe("JEE Main student", () => {
  it("chooses JEE Main at signup, with a target out of 300", () => {
    const r = parseOnboarding(form({ ...base, exam: "jee-main", targetScore: "250" }), "ravi@example.in", NOW);
    expect(r.ok && r.data.exam).toBe("jee-main");
    expect(r.ok && r.data.targetScore).toBe(250);
    const tooHigh = parseOnboarding(form({ ...base, exam: "jee-main", targetScore: "600" }), "ravi@example.in", NOW);
    expect(tooHigh.ok && tooHigh.data.targetScore).toBeNull();
  });

  it("chooses JEE Advanced, with a target out of 360", () => {
    const r = parseOnboarding(form({ ...base, exam: "jee-advanced", targetScore: "350" }), "ravi@example.in", NOW);
    expect(r.ok && [r.data.exam, r.data.jeeGoal, r.data.targetScore]).toEqual(["jee-main", "advanced", 350]);
  });

  it("falls back to NEET for an unknown exam", () => {
    const r = parseOnboarding(form({ ...base, exam: "cat" }), "ravi@example.in", NOW);
    expect(r.ok && r.data.exam).toBe("neet");
  });

  it("only lets numbers through the numerical answer box", () => {
    for (const ok of ["", "5", "-3", "0.25", "12.", "-"]) expect(NUMERIC_INPUT.test(ok)).toBe(true);
    for (const bad of ["5a", "1e3", "1..2", "--1", " 5"]) expect(NUMERIC_INPUT.test(bad)).toBe(false);
  });

  it("counts a typed number as answered in the palette", () => {
    expect(paletteStatus({ chosen: null, marked: false, numeric: "7" })).toBe("answered");
    expect(paletteStatus({ chosen: null, marked: false, numeric: "" })).toBe("not-answered");
    expect(answeredCount(["a", "b"], { a: { chosen: null, marked: false, numeric: "3" }, b: { chosen: null, marked: true } })).toBe(1);
  });

  it("marks saved numerical answers from the database rows", () => {
    const { test, responses } = toMarkingInput(
      "t",
      JEE_MAIN_PATTERN.id,
      [
        { questionId: "n1", subject: "mathematics", chapterId: "mat12-ch07", answer: null, answerNumeric: "4" },
        { questionId: "n2", subject: "physics", chapterId: null, answer: null, answerNumeric: "2.4..2.6", keyStatus: "disputed" },
        { questionId: "m1", subject: "chemistry", chapterId: null, answer: "C" },
      ],
      [
        { question_id: "n1", chosen: null, numeric_answer: "4.0", time_taken_sec: 30, confidence: null, answered_at: null },
        { question_id: "n2", chosen: null, numeric_answer: "2.5", time_taken_sec: 30, confidence: null, answered_at: null },
        { question_id: "m1", chosen: "C", time_taken_sec: 30, confidence: null, answered_at: null },
      ],
    );
    const r = markTest(test, responses, JEE_MAIN_PATTERN);
    expect(r.questions.map((q) => q.outcome)).toEqual(["correct", "ungraded", "correct"]);
    expect(r.total.score).toBe(8);
  });
});
