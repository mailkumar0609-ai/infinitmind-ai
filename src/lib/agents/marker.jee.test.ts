import { describe, expect, it } from "vitest";
import { EXAM_MAX_SCORE, EXAM_SUBJECTS, JEE_MAIN_PATTERN, JEE_MAIN_SECTION_B_PATTERN } from "@/config/neetPattern";
import { markTest } from "@/lib/agents/marker";
import { acceptsNumeric, parseNumericKey, parseStudentNumber } from "@/lib/numericAnswer";
import type { StudentResponse, Test, TestQuestion } from "@/lib/types";

/** Full JEE Main paper: per subject 20 MCQs (key "B") then 5 numerical questions (key "7"). */
function jeeTest(): Test {
  const questions: TestQuestion[] = [];
  for (const s of JEE_MAIN_PATTERN.sections) {
    for (let i = 1; i <= s.questions; i++) {
      const numeric = i > s.questions - (s.numerical ?? 0);
      questions.push({
        questionId: `${s.subject}-${i}`,
        subject: s.subject,
        answer: numeric ? null : "B",
        numericKey: numeric ? "7" : null,
      });
    }
  }
  return { id: "jee", patternId: JEE_MAIN_PATTERN.id, questions };
}

const answers = (t: Test, mcq: "B" | "A" | null, num: string | null): StudentResponse[] =>
  t.questions.map((q) => (q.numericKey ? { questionId: q.questionId, chosen: null, numeric: num } : { questionId: q.questionId, chosen: mcq }));

describe("JEE Main pattern", () => {
  it("has 75 questions, 300 marks, Maths-Physics-Chemistry as NTA prints it", () => {
    expect(EXAM_SUBJECTS["jee-main"]).toEqual(["mathematics", "physics", "chemistry"]);
    expect(EXAM_MAX_SCORE["jee-main"]).toBe(300);
    expect(EXAM_MAX_SCORE.neet).toBe(720);
  });
});

describe("markTest with numerical-value questions", () => {
  it("scores 300 when everything is right", () => {
    const t = jeeTest();
    const r = markTest(t, answers(t, "B", "7"), JEE_MAIN_PATTERN);
    expect(r.total.score).toBe(300);
    expect(r.total.maxScore).toBe(300);
    expect(r.bySubject.mathematics?.score).toBe(100);
    expect(r.warnings).toEqual([]);
  });

  it("gives −1 for a wrong number and 0 for a blank one", () => {
    const t = jeeTest();
    const r = markTest(t, answers(t, "B", "8"), JEE_MAIN_PATTERN);
    expect(r.total.score).toBe(60 * 4 - 15);
    const blank = markTest(t, answers(t, "B", "  "), JEE_MAIN_PATTERN);
    expect(blank.total.score).toBe(240);
    expect(blank.total.unattempted).toBe(15);
  });

  it("accepts equal numbers written differently, ranges and several values", () => {
    expect(acceptsNumeric(parseNumericKey("7")!, "07")).toBe(true);
    expect(acceptsNumeric(parseNumericKey("7")!, "7.0")).toBe(true);
    expect(acceptsNumeric(parseNumericKey("0.5")!, ".5")).toBe(true);
    expect(acceptsNumeric(parseNumericKey("5|6")!, "6")).toBe(true);
    expect(acceptsNumeric(parseNumericKey("2.4..2.6")!, "2.55")).toBe(true);
    expect(acceptsNumeric(parseNumericKey("2.4..2.6")!, "2.7")).toBe(false);
    expect(acceptsNumeric(parseNumericKey("-3")!, "-3")).toBe(true);
  });

  it("rejects input that is not a number, and never grades a bad key", () => {
    expect(parseStudentNumber("7a")).toBeNull();
    expect(parseStudentNumber("1e3")).toBeNull();
    expect(parseNumericKey("abc")).toBeNull();
    expect(parseNumericKey("3..1")).toBeNull();
    const t: Test = { id: "x", patternId: JEE_MAIN_PATTERN.id, questions: [{ questionId: "q", subject: "physics", answer: null, numericKey: "x" }] };
    const r = markTest(t, [{ questionId: "q", chosen: null, numeric: "1" }], JEE_MAIN_PATTERN);
    expect(r.questions[0].outcome).toBe("ungraded");
    expect(r.total.maxScore).toBe(0);
  });

  it("gives bonus marks to everyone on a dropped numerical question", () => {
    const t: Test = { id: "x", patternId: JEE_MAIN_PATTERN.id, questions: [{ questionId: "q", subject: "mathematics", answer: "BONUS", numericKey: "4" }] };
    expect(markTest(t, [], JEE_MAIN_PATTERN).total.score).toBe(4);
  });

  it("ignores an option letter sent for a numerical question", () => {
    const t: Test = { id: "x", patternId: JEE_MAIN_PATTERN.id, questions: [{ questionId: "q", subject: "physics", answer: null, numericKey: "2" }] };
    const r = markTest(t, [{ questionId: "q", chosen: "A" }], JEE_MAIN_PATTERN);
    expect(r.questions[0].outcome).toBe("unattempted");
  });

  it("2021–2024 papers: only the first 5 numerical answers per subject count", () => {
    const questions: TestQuestion[] = Array.from({ length: 10 }, (_, i) => ({ questionId: `m${21 + i}`, subject: "mathematics" as const, answer: null, numericKey: "1", qNo: 21 + i }));
    const t: Test = { id: "x", patternId: JEE_MAIN_SECTION_B_PATTERN.id, questions };
    const seven = questions.slice(0, 7).map((q) => ({ questionId: q.questionId, chosen: null, numeric: "1" }));
    const r = markTest(t, seven, JEE_MAIN_SECTION_B_PATTERN);
    expect(r.total.score).toBe(20);
    expect(r.total.maxScore).toBe(20);
    expect(r.total.excluded).toBe(5);
  });
});
