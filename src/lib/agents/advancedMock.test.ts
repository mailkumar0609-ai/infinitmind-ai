import { describe, expect, it } from "vitest";
import rows from "../../../data/processed/jee_advanced_questions.json";
import { JEE_ADVANCED_MOCK } from "@/config/neetPattern";
import type { MarkingResult } from "@/lib/types";
import { advancedMockTitle, advancedTotal, parseAdvancedMock, pickAdvancedMock, type AdvancedQuestion } from "./advancedMock";

const pool: AdvancedQuestion[] = rows
  .filter((q) => q.c && /-ch/.test(q.c))
  .map((q) => ({ id: `${q.p}_q${q.n}`, subject: q.s as AdvancedQuestion["subject"], chapterId: q.c!, kind: q.y === "M" ? "multi" : q.y === "N" ? "num" : "one", marks: q.mc, year: Number(q.p.slice(0, 4)) }));
const by = new Map(pool.map((q) => [q.id, q]));

describe("JEE Advanced mock", () => {
  it("fills both papers from the real question bank in the 2026 layout", () => {
    const papers = pickAdvancedMock(pool, new Set())!;
    expect(papers.map((p) => p.length)).toEqual([48, 54]);
    expect(new Set(papers.flat()).size).toBe(102);
    papers.forEach((ids, k) => {
      const want = ["mathematics", "physics", "chemistry"].flatMap((s) => JEE_ADVANCED_MOCK.papers[k].flatMap((x) => Array(x.questions).fill(`${s} ${x.kind}`)));
      expect(ids.map((id) => `${by.get(id)!.subject} ${by.get(id)!.kind}`)).toEqual(want);
    });
    expect(Math.max(...papers.flat().map((id) => by.get(id)!.year))).toBeLessThanOrEqual(2022);
  });
  it("gives new questions in the next mocks", () => {
    const seen = new Set<string>();
    for (let i = 0; i < 3; i++) {
      const ids = pickAdvancedMock(pool, seen)!.flat();
      expect(ids.filter((id) => seen.has(id)).length, `mock ${i + 1}`).toBe(0);
      ids.forEach((id) => seen.add(id));
    }
  });
  it("needs every subject and the total for a rank list", () => {
    const r = (m: number, p: number, c: number) => ({ total: { score: m + p + c, maxScore: 180 }, bySubject: { mathematics: { score: m, maxScore: 60 }, physics: { score: p, maxScore: 60 }, chemistry: { score: c, maxScore: 60 } } }) as unknown as MarkingResult;
    expect(advancedTotal([r(20, 20, 20), r(20, 20, 20)]).lists.every((l) => l.ok)).toBe(true);
    const weak = advancedTotal([r(50, 30, 1), r(50, 30, 1)]);
    expect(weak.percent).toBe(45);
    expect(weak.lists.every((l) => !l.ok)).toBe(true);
    expect(advancedTotal([r(9, 8, 8), r(9, 8, 8)]).lists.map((l) => l.ok)).toEqual([false, false, true]);
  });
  it("finds its own tests by title", () => {
    expect(parseAdvancedMock(advancedMockTitle(3, 2))).toEqual({ n: 3, paper: 2 });
    expect(parseAdvancedMock("JEE Advanced · Vectors (10 questions)")).toBeNull();
  });
});
