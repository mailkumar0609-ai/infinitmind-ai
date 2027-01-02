import { describe, expect, it } from "vitest";
import rows from "../../../data/processed/jee_advanced_questions.json";
import { fromPrepChoice, prepChoice } from "@/config/neetPattern";
import { jeeFocus, jeeYearFor } from "@/config/jeeDates";
import type { MarkingResult } from "@/lib/types";
import { ADVANCED_MIN_QUESTIONS, predictAdvanced } from "./advancedPredict";
import { decideJeeMission } from "./mission";
import { HIGH_PROBABILITY_CHAPTERS, jeeSummary, type JeeAttempt } from "./progress";

const S = ["mathematics", "physics", "chemistry"] as const;
const NOW = Date.parse("2027-03-10");
/** share: part of the marks won, by subject; every question has 4 marks, -1 for a wrong one. */
const attempt = (id: string, right: Record<string, number>, n: number, at = "2027-03-01", attemptRate = 0.9): JeeAttempt => ({
  id, title: id, exam: "jee-advanced", submittedAt: at,
  result: { attemptRate, patternId: "jee-advanced", total: { score: 60, maxScore: 180 }, bySubject: {}, questions: S.flatMap((subject) => Array.from({ length: n }, (_, i) => ({ questionId: `${id}-${subject}-${i}`, subject, chapterId: "x", outcome: i < right[subject] ? "correct" : i % 2 ? "wrong" : "unattempted", marks: i < right[subject] ? 4 : i % 2 ? -1 : 0, marksCorrect: 4 }))) } as unknown as MarkingResult,
});
const same = (k: number) => ({ mathematics: k, physics: k, chemistry: k });

describe("JEE Advanced as a goal", () => {
  it("is one choice in the forms and two values in the database", () => {
    expect(fromPrepChoice("jee-advanced")).toEqual({ exam: "jee-main", jeeGoal: "advanced" });
    expect(fromPrepChoice("jee-main")).toEqual({ exam: "jee-main", jeeGoal: "main" });
    expect(fromPrepChoice("x")).toEqual({ exam: "neet", jeeGoal: "main" });
    expect([prepChoice("jee-main", "advanced"), prepChoice("neet", "advanced")]).toEqual(["jee-advanced", "neet"]);
  });
  it("puts JEE Main first in the three weeks before a session, then goes back to JEE Advanced", () => {
    const s = { goal: "advanced" as const, targetYear: 2027, class11: false };
    expect(jeeFocus("2027-01-02", s)).toMatchObject({ level: "main", mainSoon: 18, days: 141, exam: { key: "jcAdvanced" } });
    expect(jeeFocus("2027-02-10", s)).toMatchObject({ level: "advanced", mainSoon: null });
    expect(jeeFocus("2027-03-12", s)).toMatchObject({ level: "main", mainSoon: 21 });
    expect(jeeFocus("2027-04-20", s)).toMatchObject({ level: "advanced", days: 33 });
    expect(jeeYearFor("2027-04-20", 2027, false, "advanced")).toBe(2027);
    expect(jeeYearFor("2027-05-24", 2027, false, "advanced")).toBe(2028);
    expect(jeeFocus("2027-01-02", { ...s, goal: "main" })).toMatchObject({ level: "main", mainSoon: null, days: 18 });
  });
  it("says why a mission is JEE Main work, and gives JEE Advanced papers otherwise", () => {
    const base = { today: "2027-02-10", subjects: [...S], stats: [], due: [], missions: ["05", "06", "07", "08"].map((d) => ({ date: `2027-02-${d}`, kind: "focus" as const, status: "done" as const, focusIds: [] })), tests: 3, lastFullPaper: null };
    expect(decideJeeMission({ ...base, level: "advanced", daysToExam: 100 })).toMatchObject({ kind: "mock", reasons: [{ key: "rsJaMock" }] });
    expect(decideJeeMission({ ...base, level: "main", mainSoon: 18, daysToExam: 18 }).reasons[0]).toEqual({ key: "rsJaMainFirst", vars: { d: 18 } });
  });
  it("averages full JEE Advanced papers out of 360", () => {
    const s = jeeSummary([attempt("a", same(8), 16), attempt("short", same(5), 5)], [], [...S]);
    expect(s.advancedAverage).toEqual({ score: 120, papers: 1 });
    expect(s.mainAverage).toBeNull();
  });
});

describe("predictAdvanced", () => {
  it("needs enough questions in every subject", () => {
    const p = predictAdvanced([attempt("a", same(5), 12)], NOW);
    expect(p).toMatchObject({ enoughData: false, needed: 3 * (ADVANCED_MIN_QUESTIONS - 12), score: null, lists: [] });
  });
  it("gives a range around the share of marks won", () => {
    const p = predictAdvanced([attempt("a", same(20), 40)], NOW); // 20 right, 10 wrong, 10 blank = 70 of 160 marks
    expect(p.score).toBe(160);
    expect(p.low!).toBeLessThan(160);
    expect(p.high!).toBeGreaterThan(160);
    expect(p.lists.map((l) => l.chance)).toEqual(["likely", "likely", "likely"]);
  });
  it("fails the qualifying rule for one weak subject", () => {
    expect(predictAdvanced([attempt("a", { mathematics: 30, physics: 30, chemistry: 0 }, 40)], NOW).lists.every((l) => l.chance === "no")).toBe(true);
  });
  it("leaves out old and only opened attempts, and counts a repeated question once", () => {
    const a = attempt("a", same(10), 20);
    expect(predictAdvanced([a, { ...a, submittedAt: "2027-03-05" }], NOW).questions).toBe(60);
    expect(predictAdvanced([attempt("old", same(10), 20, "2026-12-01"), attempt("opened", same(1), 20, "2027-03-01", 0.05)], NOW).questions).toBe(0);
  });
});

it("the shares in the help text: 8 most asked chapters of 2013–2024 in the papers of 2025 and 2026", () => {
  const q = rows.filter((x) => x.c && x.c.includes("-ch")).map((x) => ({ s: x.s, c: x.c!, y: Number(x.p.slice(0, 4)) }));
  const share = S.map((s) => {
    const n = new Map<string, number>();
    for (const x of q) if (x.s === s && x.y >= 2013 && x.y <= 2024) n.set(x.c, (n.get(x.c) ?? 0) + 1);
    const top = new Set([...n].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, HIGH_PROBABILITY_CHAPTERS).map((x) => x[0]));
    const test = q.filter((x) => x.s === s && x.y >= 2025);
    return Math.round((100 * test.filter((x) => top.has(x.c)).length) / test.length);
  });
  expect(share).toEqual([50, 63, 69]);
});
