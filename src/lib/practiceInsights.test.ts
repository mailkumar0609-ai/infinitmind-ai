import { describe, expect, it } from "vitest";
import { mistakeQueue, timeAnalysis, weakChapters } from "./practiceInsights";

const day = (d: number) => new Date(Date.UTC(2026, 10, 1 + d, 10)).toISOString();

describe("mistakeQueue", () => {
  it("brings a wrong answer back later, and ignores questions never got wrong", () => {
    const events = [
      { questionId: "a", at: day(0), correct: false },
      { questionId: "b", at: day(0), correct: true },
    ];
    expect(mistakeQueue(events, new Date(day(0))).due).toEqual([]);
    const later = mistakeQueue(events, new Date(day(10)));
    expect(later.due.map((d) => d.questionId)).toEqual(["a"]);
    expect(later.tracked).toBe(1);
  });

  it("a right answer after the mistake pushes the next revision further out", () => {
    const once = mistakeQueue([{ questionId: "a", at: day(0), correct: false }], new Date(day(0)));
    const fixed = mistakeQueue(
      [
        { questionId: "a", at: day(0), correct: false },
        { questionId: "a", at: day(2), correct: true },
      ],
      new Date(day(2)),
    );
    expect(Date.parse(fixed.nextDue!)).toBeGreaterThan(Date.parse(once.nextDue!));
  });

  it("puts the most forgotten first", () => {
    const events = [
      { questionId: "old", at: day(0), correct: false },
      { questionId: "new", at: day(5), correct: false },
    ];
    expect(mistakeQueue(events, new Date(day(30))).due.map((d) => d.questionId)).toEqual(["old", "new"]);
  });
});

describe("weakChapters", () => {
  it("needs enough questions and ranks lowest accuracy first; skipped counts as not known", () => {
    const r = (chapterId: string, outcome: "correct" | "wrong" | "unattempted" | "bonus") => ({ chapterId, outcome });
    const res = weakChapters([
      r("x", "correct"), r("x", "wrong"), r("x", "wrong"),
      r("y", "correct"), r("y", "correct"), r("y", "unattempted"),
      r("z", "wrong"), r("z", "wrong"),
      r("p", "correct"), r("p", "correct"), r("p", "correct"),
      r("x", "bonus"),
    ]);
    expect(res.map((c) => c.chapterId)).toEqual(["x", "y"]);
    expect(res[0].seen).toBe(3);
  });
});

describe("timeAnalysis", () => {
  it("adds time per subject and lists slow wrong answers", () => {
    const a = timeAnalysis([
      { n: 1, subject: "physics", outcome: "wrong", timeTakenSec: 150 },
      { n: 2, subject: "physics", outcome: "correct", timeTakenSec: 50 },
      { n: 3, subject: "botany", outcome: "wrong", timeTakenSec: 30 },
      { n: 4, subject: "botany", outcome: "unattempted", timeTakenSec: null },
    ])!;
    expect(a.bySubject.find((s) => s.subject === "physics")).toMatchObject({ questions: 2, totalSec: 200, avgSec: 100, correct: 1 });
    expect(a.slowest[0]).toEqual({ n: 1, sec: 150, outcome: "wrong" });
    expect(a.slowWrong).toEqual([{ n: 1, sec: 150 }]);
    expect(a.slowWrongSec).toBe(150);
  });

  it("returns null when no time was recorded", () => {
    expect(timeAnalysis([{ n: 1, subject: "physics", outcome: "wrong", timeTakenSec: null }])).toBeNull();
  });
});
