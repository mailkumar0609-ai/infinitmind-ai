import { describe, expect, it } from "vitest";
import { ATTEMPT_FROM, REVIEW_MIN, odds, skillMarks, strategy } from "./examSkills";
import type { MarkingResult } from "@/lib/types";

type Q = MarkingResult["questions"][number] & { marked?: boolean };
const q = (subject: string, outcome: Q["outcome"], sec: number | null, marked = false): Q =>
  ({ questionId: `q${Math.random()}`, subject, chapterId: null, outcome, marks: 0, chosen: outcome === "unattempted" ? null : "A", answer: "A", timeTakenSec: sec, confidence: null, marked }) as Q;

describe("skillMarks: marks won back by exam technique alone", () => {
  it("quick wrong guesses: each skip saves the −1", () => {
    const r = { questions: [q("zoology", "wrong", 8), q("zoology", "wrong", 10), q("zoology", "wrong", 40), q("zoology", "correct", 9)] };
    expect(skillMarks(r).quickGuesses).toEqual({ count: 2, marks: 2 });
  });
  it("unsure (marked) answers that cost marks overall can be skipped; a net gain is kept", () => {
    const losing = { questions: [q("physics", "correct", 60, true), ...Array.from({ length: 6 }, () => q("physics", "wrong", 60, true))] };
    expect(skillMarks(losing).unsure).toEqual({ count: 7, right: 1, marks: 2 }); // 4 − 6 = −2 → +2 by skipping
    const winning = { questions: [q("physics", "correct", 60, true), q("physics", "correct", 60, true), q("physics", "wrong", 60, true)] };
    expect(skillMarks(winning).unsure.marks).toBe(0);
  });
  it("time sinks only count when questions were left blank at the end", () => {
    const body = Array.from({ length: 12 }, () => q("chemistry", "correct", 60));
    const sinks = [q("chemistry", "wrong", 300), q("chemistry", "wrong", 240)];
    const blanks = Array.from({ length: 6 }, () => q("chemistry", "unattempted", null));
    const t = skillMarks({ questions: [...sinks, ...body, ...blanks] }).timeSinks;
    expect(t.count).toBe(2);
    expect(t.minutes).toBe(9);
    expect(t.blankAtEnd).toBe(5); // the last quarter of 20 questions
    expect(t.estMarks).toBeGreaterThan(0);
    expect(skillMarks({ questions: [...sinks, ...body] }).timeSinks.estMarks).toBe(0);
  });
});

describe("odds: the student's own chance of being right", () => {
  it("separates quick, unsure and other answers; too few → unknown", () => {
    const m = {
      questions: [
        ...Array.from({ length: 10 }, (_, i) => q("zoology", i < 1 ? "correct" : "wrong", 8)),
        ...Array.from({ length: 10 }, (_, i) => q("zoology", i < 4 ? "correct" : "wrong", 60, true)),
        ...Array.from({ length: 3 }, () => q("zoology", "correct", 50)),
      ],
    };
    const o = odds([m]);
    expect(o.quick).toEqual({ n: 10, p: 0.1, perAnswer: -0.5 });
    expect(o.unsure).toEqual({ n: 10, p: 0.4, perAnswer: 1 });
    expect(o.other).toEqual({ n: 3, p: null, perAnswer: null });
  });
});

describe("strategy: a personal exam-day plan", () => {
  const paper = { questions: { physics: 45, chemistry: 45, biology: 90 }, minutes: 180 };
  const mock = {
    questions: [
      ...Array.from({ length: 45 }, (_, i) => q("physics", i < 15 ? "correct" : "wrong", 90)),
      ...Array.from({ length: 45 }, (_, i) => q("chemistry", i < 25 ? "correct" : "wrong", 60)),
      ...Array.from({ length: 90 }, (_, i) => q(i % 2 ? "botany" : "zoology", i < 70 ? "correct" : "wrong", 40)),
    ],
  };
  it("most marks per minute first; minutes fit the 3 hours minus review; clock checkpoints from 2 pm", () => {
    const s = strategy([mock], paper)!;
    expect(s.order.map((o) => o.subject)).toEqual(["biology", "chemistry", "physics"]);
    expect(s.order.reduce((a, o) => a + o.minutes, 0)).toBe(180 - REVIEW_MIN);
    expect(s.order.at(-1)!.doneBy).toBe("16:50");
    expect(s.order[0].doneBy.startsWith("14:") || s.order[0].doneBy.startsWith("15:")).toBe(true);
  });
  it("first-pass limit from the student's own pace, kept between 45 and 150 seconds", () => {
    expect(strategy([mock], paper)!.firstPassSec).toBe(60);
  });
  it("attempt-or-skip rule from their own unsure answers", () => {
    const unsureGood = { questions: [...mock.questions, ...Array.from({ length: 10 }, (_, i) => q("zoology", i < 4 ? "correct" : "wrong", 60, true))] };
    expect(strategy([unsureGood], paper)).toMatchObject({ attemptUnsure: true, unsureP: 0.4 });
    const unsureBad = { questions: [...mock.questions, ...Array.from({ length: 10 }, (_, i) => q("zoology", i < 1 ? "correct" : "wrong", 60, true))] };
    expect(strategy([unsureBad], paper)!.attemptUnsure).toBe(false);
    expect(ATTEMPT_FROM).toBeGreaterThan(0.2);
    expect(strategy([mock], paper)!.attemptUnsure).toBeNull();
  });
  it("needs real timing data", () => {
    expect(strategy([{ questions: [q("physics", "correct", null)] }], paper)).toBeNull();
  });
});
