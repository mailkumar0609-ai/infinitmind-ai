import { describe, expect, it } from "vitest";
import { JEE_ADVANCED_PATTERN } from "@/config/neetPattern";
import { markTest, scoreMulti } from "@/lib/agents/marker";
import { acceptsNumeric, numericKeyText, parseNumericKey } from "@/lib/numericAnswer";
import { formatMultiKey, toMarkingInput, toMultiKey, type KeyRow, type ResponseRow } from "@/lib/report";
import { parseState, serializeState } from "@/lib/offlineAttempt";

const M = { correct: 4, wrong: -2, partial: true };

describe("scoreMulti: the rules printed in the JEE Advanced papers", () => {
  it("gives full marks only for exactly the official set", () => {
    expect(scoreMulti([["A", "C"]], ["C", "A"], M)).toEqual({ marks: 4, full: true });
    expect(scoreMulti([["B"]], ["B"], M)).toEqual({ marks: 4, full: true });
  });
  it("gives +1 per correct option when only correct ones are ticked", () => {
    expect(scoreMulti([["A", "B", "C", "D"]], ["A", "B", "D"], M).marks).toBe(3);
    expect(scoreMulti([["A", "B", "D"]], ["A", "D"], M).marks).toBe(2);
    expect(scoreMulti([["A", "B", "D"]], ["D"], M).marks).toBe(1);
  });
  it("gives the negative marks as soon as one wrong option is ticked", () => {
    expect(scoreMulti([["A", "B", "D"]], ["A", "B", "C"], M).marks).toBe(-2);
    expect(scoreMulti([["A", "B", "D"]], ["A", "B", "C", "D"], M).marks).toBe(-2);
  });
  it("has no partial marks in the years without them", () => {
    expect(scoreMulti([["A", "B"]], ["A"], { correct: 4, wrong: -1 }).marks).toBe(-1);
  });
  it("uses the best of several accepted sets", () => {
    expect(scoreMulti([["A", "D"], ["D"]], ["D"], M)).toEqual({ marks: 4, full: true });
    expect(scoreMulti([["B", "C", "D"], ["C", "D"]], ["C", "D"], M).marks).toBe(4);
  });
});

describe("keys", () => {
  it("reads alternatives", () => {
    expect(toMultiKey("A,D|D")).toEqual([["A", "D"], ["D"]]);
    expect(toMultiKey("A,E")).toBeNull();
    expect(formatMultiKey([["A", "D"], ["D"]])).toBe("A, D or D");
  });
  it("reads several numeric ranges", () => {
    const k = parseNumericKey("0.5..0.5|3.13..3.15")!;
    expect(acceptsNumeric(k, "0.5")).toBe(true);
    expect(acceptsNumeric(k, "3.14")).toBe(true);
    expect(acceptsNumeric(k, "2")).toBe(false);
    expect(numericKeyText(k)).toBe("0.5 or 3.13 to 3.15");
    expect(acceptsNumeric(parseNumericKey("-0.25..-0.23|0.23..0.25")!, "-0.24")).toBe(true);
    expect(parseNumericKey("1..2|x")).toBeNull();
  });
});

describe("markTest with a JEE Advanced paper", () => {
  const key = (k: Partial<KeyRow> & { questionId: string }): KeyRow => ({ subject: "physics", chapterId: null, answer: null, ...k });
  const resp = (r: Partial<ResponseRow> & { question_id: string }): ResponseRow => ({ chosen: null, time_taken_sec: null, confidence: null, answered_at: null, ...r });
  const keys = [
    key({ questionId: "s", answer: "B", marksCorrect: 3, marksWrong: -1 }),
    key({ questionId: "m", multiCorrect: true, answerMulti: "A,B,D", marksCorrect: 4, marksWrong: -2, marksPartial: true }),
    key({ questionId: "n", answerNumeric: "2.3..2.31", marksCorrect: 4, marksWrong: 0 }),
    key({ questionId: "b", answer: "BONUS", marksCorrect: 3, marksWrong: 0 }),
  ];
  const mark = (rows: ResponseRow[]) => {
    const i = toMarkingInput("t", JEE_ADVANCED_PATTERN.id, keys, rows);
    return markTest(i.test, i.responses, JEE_ADVANCED_PATTERN);
  };
  it("uses each question's own marks for score and maximum", () => {
    const r = mark([resp({ question_id: "s", chosen: "B" }), resp({ question_id: "m", chosen_multi: "A,B,D" }), resp({ question_id: "n", numeric_answer: "2.3" })]);
    expect(r.total.score).toBe(14);
    expect(r.total.maxScore).toBe(14);
  });
  it("marks partly right, wrong and blank answers", () => {
    const r = mark([resp({ question_id: "s", chosen: "A" }), resp({ question_id: "m", chosen_multi: "A,D" }), resp({ question_id: "n", numeric_answer: "9" })]);
    expect(r.questions.map((q) => q.marks)).toEqual([-1, 2, 0, 3]);
    expect(r.questions[1].partial).toBe(true);
    expect(mark([]).questions.map((q) => q.outcome)).toEqual(["unattempted", "unattempted", "unattempted", "bonus"]);
  });
  it("does not grade a multi question without a usable key", () => {
    const i = toMarkingInput("t", JEE_ADVANCED_PATTERN.id, [key({ questionId: "m", multiCorrect: true })], [resp({ question_id: "m", chosen_multi: "A" })]);
    expect(markTest(i.test, i.responses, JEE_ADVANCED_PATTERN).questions[0].outcome).toBe("ungraded");
  });
});

it("keeps ticked options on the device while offline", () => {
  const raw = serializeState([{ questionId: "q1", chosen: null, multi: ["A", "C"], marked: false, addSeconds: 3 }], 0, false, 1);
  expect(parseState(raw).queue[0].multi).toEqual(["A", "C"]);
});
