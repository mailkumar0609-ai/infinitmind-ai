import { describe, expect, it } from "vitest";
import { jeeDates, jeeYearFor, nextJeeMain } from "@/config/jeeDates";
import { predictSections } from "@/lib/agents/predictor";
import { seededRng, type PoolQuestion } from "@/lib/agents/testBuilder";
import type { MarkingResult } from "@/lib/types";
import { decideJeeMission, jeeMissionQuestions, type JeeMissionInput } from "./mission";
import { chapterChances, type ChapterStat } from "./progress";

const S = ["mathematics", "physics", "chemistry"] as const;
const stat = (id: string, subject: (typeof S)[number], available: number, seen = 0, right = 0): ChapterStat => ({ id, subject, name: id, available, seen, right, accuracy: seen ? right / seen : null });
const stats = S.flatMap((s) => [stat(`${s}-a`, s, 40), stat(`${s}-b`, s, 30), stat(`${s}-c`, s, 5)]);
const base: JeeMissionInput = { today: "2027-01-05", subjects: [...S], stats, due: [], missions: [], tests: 3, lastFullPaper: "2027-01-04", daysToExam: 60 };
const done = (date: string, focusIds: string[] = [], kind: "focus" | "review" = "focus") => ({ date, kind, status: "done" as const, focusIds });

describe("decideJeeMission", () => {
  it("starts with the most asked chapter of each subject", () => {
    const d = decideJeeMission({ ...base, tests: 0 });
    expect(d.kind).toBe("warmup");
    expect(d.focus.map((c) => c.id)).toEqual(["mathematics-a", "physics-a", "chemistry-a"]);
  });
  it("moves to another chapter the next day", () => {
    const d = decideJeeMission({ ...base, missions: [done("2027-01-04", ["mathematics-a"])] });
    expect(d.focus.map((c) => c.id)).toEqual(["mathematics-b", "physics-a", "chemistry-a"]);
  });
  it("brings mistakes back, and makes a review day when many are due", () => {
    expect(decideJeeMission({ ...base, due: ["q1", "q2"] })).toMatchObject({ kind: "focus", reviewIds: ["q1", "q2"] });
    const many = Array.from({ length: 12 }, (_, i) => `q${i}`);
    expect(decideJeeMission({ ...base, due: many })).toMatchObject({ kind: "review" });
    expect(decideJeeMission({ ...base, due: many }).reviewIds).toHaveLength(10);
    expect(decideJeeMission({ ...base, due: many, missions: [done("2027-01-04", [], "review")] })).toMatchObject({ kind: "focus" });
  });
  it("gives a full paper each week of work, more often near the exam, never in the last two days", () => {
    const week = ["2027-01-01", "2027-01-02", "2027-01-03", "2027-01-04"].map((d) => done(d));
    expect(decideJeeMission({ ...base, missions: week, lastFullPaper: "2026-12-29" }).kind).toBe("mock");
    expect(decideJeeMission({ ...base, missions: week, lastFullPaper: null }).kind).toBe("mock");
    expect(decideJeeMission({ ...base, missions: week, lastFullPaper: "2026-12-31" }).kind).toBe("focus");
    expect(decideJeeMission({ ...base, missions: week, lastFullPaper: "2026-12-31", daysToExam: 17 }).kind).toBe("mock");
    expect(decideJeeMission({ ...base, missions: week, lastFullPaper: "2026-12-29", daysToExam: 2 }).kind).toBe("focus");
    expect(decideJeeMission({ ...base, missions: [], lastFullPaper: "2026-12-01" }).kind).toBe("focus");
  });
});

describe("jeeMissionQuestions", () => {
  const pool: PoolQuestion[] = stats.flatMap((c) => Array.from({ length: 10 }, (_, i) => ({ id: `${c.id}-${i}`, subject: c.subject, chapterId: c.id, chapterOrder: 0, qNo: i, seen: i < 6, numeric: i === 9 })));
  it("takes 15 questions in paper order, equal parts, new ones first, no repeats", () => {
    const d = decideJeeMission({ ...base, due: ["physics-c-1"] });
    const ids = jeeMissionQuestions(d, pool, [...S], seededRng(1));
    expect(new Set(ids).size).toBe(15);
    expect(ids).toContain("physics-c-1");
    expect(ids.map((id) => S.indexOf(id.split("-")[0] as (typeof S)[number]))).toEqual([...ids.map((id) => S.indexOf(id.split("-")[0] as (typeof S)[number]))].sort());
    for (const s of S) expect([6, 7, 8, 9].every((i) => ids.includes(`${s}-a-${i}`))).toBe(true);
  });
});

describe("JEE dates", () => {
  it("counts to the next session and rolls over after April", () => {
    expect(nextJeeMain(2027, "2026-12-30")).toMatchObject({ key: "jcSession1", from: "2027-01-20", confirmed: true });
    expect(nextJeeMain(2027, "2027-02-10")).toMatchObject({ key: "jcSession2", from: "2027-04-02", confirmed: true });
    expect(nextJeeMain(2027, "2027-04-20")).toBeNull();
    expect(jeeYearFor("2026-12-30", null, false)).toBe(2027);
    expect(jeeYearFor("2026-12-30", null, true)).toBe(2028);
    expect(jeeYearFor("2027-05-01", 2027, false)).toBe(2028);
    expect(jeeDates(2028).every((d) => !d.confirmed)).toBe(true);
  });
});

describe("chapter chances and score range", () => {
  it("turns question counts into questions per paper", () => {
    const c = chapterChances([stat("a", "physics", 30), stat("b", "physics", 70), stat("m", "mathematics", 9)], "physics", 25);
    expect(c.map((x) => [x.id, x.perPaper])).toEqual([["b", 17.5], ["a", 7.5]]);
  });
  it("needs answers in every subject, then gives a range inside the paper", () => {
    const result = (n: number, subjects: readonly (typeof S)[number][]) =>
      ({ questions: subjects.flatMap((subject) => Array.from({ length: n }, (_, i) => ({ questionId: `${subject}${i}`, subject, chapterId: `${subject}-a`, outcome: i % 2 ? "correct" : "wrong" }))) }) as unknown as MarkingResult;
    const sections = S.map((subject) => ({ subject, questions: 25, weights: new Map([[`${subject}-a`, 1]]) }));
    expect(predictSections([result(20, ["physics"])], sections).enoughData).toBe(false);
    const p = predictSections([result(20, S)], sections);
    expect(p.enoughData).toBe(true);
    expect(p.maxScore).toBe(300);
    expect(p.low!).toBeLessThan(p.score!);
    expect(p.high!).toBeGreaterThan(p.score!);
  });
});
