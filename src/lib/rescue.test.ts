import { describe, expect, it } from "vitest";
import type { MistakeType, QuestionResult } from "@/lib/types";
import { rescueFrom, type DoneTest } from "./rescue";

const q = (id: string, outcome: string, o: Partial<QuestionResult> = {}) => ({ questionId: id, chapterId: "c1", outcome, marks: outcome === "correct" ? 4 : outcome === "wrong" ? -1 : 0, confidence: null, ...o }) as QuestionResult;
const test = (at: string, questions: QuestionResult[], attemptRate = 1, why: [string, MistakeType][] = []): DoneTest => ({ at, questions, attemptRate, why: new Map(why) });
const NOW = new Date("2027-01-10T00:00:00Z");

describe("rescueFrom", () => {
  it("sorts lost marks by reason", () => {
    const r = rescueFrom([test("2027-01-01T00:00:00Z", [q("a", "wrong", { confidence: 0.9 }), q("b", "wrong"), q("c", "wrong"), q("d", "unattempted"), q("e", "correct"), q("f", "bonus")], 1, [["b", "careless"]])], NOW);
    expect(r.groups.map((g) => [g.kind, g.marks, g.questions])).toEqual([["sure", 5, 1], ["slip", 5, 1], ["gap", 5, 1], ["blank", 4, 1]]);
    expect(r.total).toBe(19);
  });
  it("counts the latest answer only, and what was won back", () => {
    const r = rescueFrom([test("2027-01-05T00:00:00Z", [q("a", "correct")]), test("2027-01-01T00:00:00Z", [q("a", "wrong"), q("b", "correct")]), test("2027-01-06T00:00:00Z", [q("b", "wrong", { confidence: 0.9 })])], NOW);
    expect(r).toMatchObject({ total: 5, rescued: 5, groups: [{ kind: "sure", ready: ["b"] }] });
  });
  it("waits before asking again, and uses the question's own marks", () => {
    const r = rescueFrom([test("2027-01-09T23:00:00Z", [q("new", "wrong")]), test("2027-01-02T00:00:00Z", [q("old", "wrong", { marks: 1, marksCorrect: 3 })])], NOW);
    expect(r.groups[0]).toMatchObject({ kind: "gap", marks: 7, questions: 2, ready: ["old"] });
  });
  it("leaves out blanks of a test that was only opened", () => {
    expect(rescueFrom([test("2027-01-01T00:00:00Z", [q("a", "unattempted")], 0.1)], NOW).total).toBe(0);
  });
});
