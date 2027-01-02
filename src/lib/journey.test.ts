import { describe, expect, it } from "vitest";
import { roundBank } from "@/config/journey";
import { beaten, bestStars, isOpen, nextChapter, nextLevel, pickRound, starsFor, type JourneyQuestion } from "./journey";

const pool: JourneyQuestion[] = [
  ...Array.from({ length: 20 }, (_, i) => ({ id: `${2000 + i}_NEET_q${i}`, style: "direct", numeric: false })),
  ...Array.from({ length: 8 }, (_, i) => ({ id: `2010_NEET_s${i}`, style: "statement-based", numeric: false })),
];

describe("journey", () => {
  it("gives stars at 60, 80 and 100 percent", () => {
    expect([2, 3, 4, 5].map((n) => starsFor(n, 5))).toEqual([0, 1, 2, 3]);
    expect([5, 6, 8, 10].map((n) => starsFor(n, 10))).toEqual([0, 1, 2, 3]);
    expect(starsFor(0, 0)).toBe(0);
  });
  it("picks questions that suit the level, without repeats, the same for the same seed", () => {
    const one = pickRound(pool, 1, new Set(), "a");
    expect(one).toHaveLength(5);
    expect(new Set(one).size).toBe(5);
    expect(one.every((id) => !id.includes("_s"))).toBe(true);
    expect(pickRound(pool, 1, new Set(), "a")).toEqual(one);
    expect(pickRound(pool, 1, new Set(), "b")).not.toEqual(one);
    expect(pickRound(pool, 3, new Set(), "a").every((id) => id.includes("_s"))).toBe(true);
    const boss = pickRound(pool, 4, new Set(), "a");
    expect(boss).toHaveLength(10);
    expect(boss.slice(0, 2).every((id) => Number(id.slice(0, 4)) >= 2018)).toBe(true);
  });
  it("goes by the difficulty once a question is rated", () => {
    const rated: JourneyQuestion[] = [0, 0.25, 0.5, 0.75, 1].flatMap((d) => Array.from({ length: 5 }, (_, i) => ({ id: `d${d}_${i}`, style: "direct", numeric: false, difficulty: d })));
    const levels = (l: 1 | 2 | 3) => new Set(pickRound(rated, l, new Set(), "a").map((id) => Number(id.slice(1).split("_")[0])));
    expect([...levels(1)].every((d) => d <= 0.25)).toBe(true);
    expect([...levels(2)].every((d) => d >= 0.25 && d <= 0.75)).toBe(true);
    expect([...levels(3)].every((d) => d >= 0.75)).toBe(true);
  });
  it("prefers unseen questions, and repeats only when the chapter has no more", () => {
    const first = pickRound(pool, 1, new Set(), "a");
    expect(pickRound(pool, 1, new Set(first), "a").some((id) => first.includes(id))).toBe(false);
    expect(pickRound(pool, 1, new Set(pool.map((q) => q.id)), "a")).toHaveLength(5);
  });
  it("opens the next level after one star; the boss is always open and finishes the chapter", () => {
    const s = bestStars([{ chapterId: "c", level: 1, right: 2, questions: 5 }, { chapterId: "c", level: 1, right: 4, questions: 5 }, { chapterId: "c", level: 2, right: 1, questions: 5 }]).get("c");
    expect(s).toEqual({ 1: 2, 2: 0 });
    expect([1, 2, 3, 4].map((l) => isOpen(s, l as 1))).toEqual([true, true, false, true]);
    expect(nextLevel(s)).toBe(2);
    expect(nextLevel(undefined)).toBe(1);
    expect([beaten({ 4: 1 }), nextLevel({ 4: 1 }), isOpen({ 4: 1 }, 3)]).toEqual([true, null, true]);
    expect(nextLevel({ 1: 1, 2: 1, 3: 1 })).toBe(4);
  });
  it("continues the last chapter, then the weakest, then the most asked", () => {
    const ch = [{ id: "a", available: 5 }, { id: "b", available: 9 }, { id: "c", available: 7 }];
    expect(nextChapter(ch, new Map(), "a", ["c"])).toBe("a");
    expect(nextChapter(ch, new Map([["a", { 4: 1 }]]), "a", ["c"])).toBe("c");
    expect(nextChapter(ch, new Map(), null, [])).toBe("b");
    expect(nextChapter(ch, new Map(ch.map((c) => [c.id, { 4: 2 }])), "a", ["b"])).toBeNull();
  });
  it("keeps one exam per JEE round", () => {
    expect(roundBank("neet", "main", 4, { main: 0, advanced: 0 })).toBe("neet");
    expect(roundBank("jee-main", "main", 4, { main: 20, advanced: 30 })).toBe("jee-main");
    expect(roundBank("jee-main", "advanced", 4, { main: 40, advanced: 12 })).toBe("jee-advanced");
    expect(roundBank("jee-main", "advanced", 1, { main: 20, advanced: 30 })).toBe("jee-main");
    expect(roundBank("jee-main", "main", 2, { main: 3, advanced: 30 })).toBe("jee-advanced");
  });
});
