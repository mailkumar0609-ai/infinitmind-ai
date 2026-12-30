import { describe, expect, it } from "vitest";
import type { MarkingResult, QuestionOutcome, Tally } from "@/lib/types";
import { chapterStats, jeePlan, jeeSummary, weakestChapters, type JeeAttempt, type JeeChapter } from "./progress";

const ch = (id: string, subject: JeeChapter["subject"], available: number): JeeChapter => ({ id, subject, name: id, available });
const chapters = [ch("m1", "mathematics", 60), ch("m2", "mathematics", 20), ch("m0", "mathematics", 0), ch("p1", "physics", 30), ch("c1", "chemistry", 30)];
const S = ["mathematics", "physics", "chemistry"] as const;
const tally = (score: number, maxScore: number): Tally => ({ score, maxScore, correct: 0, wrong: 0, unattempted: 0, bonus: 0, ungraded: 0, excluded: 0 });

function attempt(id: string, at: string, qs: [string, string | null, QuestionOutcome, boolean?][], o: Partial<MarkingResult> = {}): JeeAttempt {
  return {
    id, title: id, submittedAt: at,
    result: {
      testId: id, patternId: "jee-main-2026", total: tally(0, 0), accuracy: 0, attemptRate: 1, totalTimeSec: 0, bySubject: {}, byChapter: {}, wrongQuestionIds: [], warnings: [],
      questions: qs.map(([questionId, chapterId, outcome, partial]) => ({ questionId, subject: "mathematics", chapterId, outcome, marks: 0, chosen: null, answer: null, timeTakenSec: null, confidence: null, ...(partial ? { partial: true as const } : {}) })),
      ...o,
    } as MarkingResult,
  };
}

describe("chapterStats", () => {
  it("uses the newest result of a question, counts partly right as half and leaves out untagged questions", () => {
    const s = chapterStats([attempt("b", "2027-01-02", [["q1", "m1", "correct"], ["q2", "m1", "wrong", true], ["q9", null, "wrong"]]), attempt("a", "2027-01-01", [["q1", "m1", "wrong"]])], chapters);
    expect(s.find((c) => c.id === "m1")).toMatchObject({ seen: 2, right: 1.5, accuracy: 0.75 });
    expect(s.find((c) => c.id === "p1")!.accuracy).toBeNull();
    expect(s.some((c) => c.id === "m0")).toBe(false);
  });
  it("does not count blanks of a test that was only opened", () => {
    expect(chapterStats([attempt("a", "2027-01-01", [["q1", "m1", "unattempted"]], { attemptRate: 0.05 })], chapters)[0].seen).toBe(0);
    expect(chapterStats([attempt("a", "2027-01-01", [["q1", "m1", "unattempted"]], { attemptRate: 0.8 })], chapters)[0].seen).toBe(1);
  });
});

describe("jeePlan", () => {
  it("starts with the most asked chapters, one per subject a day, and ends with a paper", () => {
    const p = jeePlan(chapterStats([], chapters), [...S]);
    expect(p[0].chapters.map((c) => c.id)).toEqual(["m1", "p1", "c1"]);
    expect(p[1].chapters.map((c) => c.id)).toEqual(["m2"]);
    expect(p.at(-1)).toMatchObject({ day: 7, kind: "paper" });
  });
  it("moves a mastered chapter behind a weak one", () => {
    const good = Array.from({ length: 12 }, (_, i) => [`q${i}`, "m1", "correct"] as [string, string, QuestionOutcome]);
    expect(jeePlan(chapterStats([attempt("a", "2027-01-01", good)], chapters), [...S])[0].chapters[0].id).toBe("m2");
  });
});

describe("weakestChapters and jeeSummary", () => {
  it("needs three questions before calling a chapter weak", () => {
    const w = (n: number) => weakestChapters(chapterStats([attempt("a", "2027-01-01", Array.from({ length: n }, (_, i) => [`q${i}`, "m1", "wrong"] as [string, string, QuestionOutcome]))], chapters));
    expect(w(2)).toEqual([]);
    expect(w(3)[0].id).toBe("m1");
  });
  it("averages only full JEE Main papers, scaled to 300", () => {
    const qs = Array.from({ length: 61 }, (_, i) => [`q${i}`, "m1", "correct"] as [string, string, QuestionOutcome]);
    const a = [
      attempt("main", "2027-01-03", qs, { total: tally(122, 244), bySubject: { mathematics: tally(40, 100) } }),
      attempt("adv", "2027-01-02", qs, { patternId: "jee-advanced", total: tally(0, 180), bySubject: { mathematics: tally(10, 60) } }),
      attempt("short", "2027-01-01", qs.slice(0, 5), { total: tally(20, 20) }),
    ];
    const s = jeeSummary(a, chapterStats(a, chapters), [...S]);
    expect(s.mainAverage).toEqual({ score: 150, papers: 1 });
    expect(s.subjects[0]).toMatchObject({ score: 50, maxScore: 160, seenChapters: 1, chapters: 2 });
    expect(s.recent.map((r) => r.id)).toEqual(["main", "adv", "short"]);
    expect(jeeSummary([], [], [...S]).mainAverage).toBeNull();
  });
});

describe("NCERT Mathematics links", () => {
  it("points to the right part of the book", async () => {
    const { ncertPdfUrl } = await import("@/lib/ncertText");
    expect(ncertPdfUrl("mat11-ch10")).toMatch(/kemh110\.pdf$/);
    expect(ncertPdfUrl("mat12-ch06")).toMatch(/lemh106\.pdf$/);
    expect(ncertPdfUrl("mat12-ch07")).toMatch(/lemh201\.pdf$/);
  });
});

it("accepts Mathematics chapters in the test builder link", async () => {
  const { isChapterId } = await import("@/config/neetPattern");
  expect(isChapterId("mat11-ch10")).toBe(true);
  expect(isChapterId("mat13-ch10")).toBe(false);
});
