import { describe, expect, it } from "vitest";
import { apportion, pickQuestions, seededRng, type PoolQuestion } from "./testBuilder";
import { BIOLOGY_MOCK_PATTERN, NEET_UG_PATTERN, type SubjectId } from "@/config/neetPattern";

function pool(spec: [SubjectId, string, number, number?][]): PoolQuestion[] {
  // [subject, chapterId, how many, how many of them already seen]
  return spec.flatMap(([subject, chapterId, n, seen = 0], ci) =>
    Array.from({ length: n }, (_, i) => ({
      id: `${chapterId}-${i}`,
      subject,
      chapterId,
      chapterOrder: ci,
      qNo: null,
      seen: i < seen,
    })),
  );
}

describe("apportion", () => {
  it("shares places in proportion, exactly to the total", () => {
    const q = apportion(new Map([["a", 30], ["b", 10], ["c", 10]]), 10);
    expect([...q.values()].reduce((s, n) => s + n, 0)).toBe(10);
    expect(q.get("a")).toBe(6);
  });
  it("never gives a group more than it has and passes the rest on", () => {
    const q = apportion(new Map([["a", 2], ["b", 100]]), 50);
    expect(q.get("a")).toBe(1);
    expect(q.get("b")).toBe(49);
    const all = apportion(new Map([["a", 2], ["b", 3]]), 50);
    expect([all.get("a"), all.get("b")]).toEqual([2, 3]);
  });
});

describe("pickQuestions", () => {
  const p = pool([
    ["botany", "b1", 60],
    ["botany", "b2", 40],
    ["zoology", "z1", 50, 10],
    ["zoology", "z2", 50],
  ]);

  it("builds a 45 + 45 mock, Botany first, no duplicates, reproducible", () => {
    const r = pickQuestions(p, { kind: "mock", sections: BIOLOGY_MOCK_PATTERN.sections }, seededRng(1));
    expect(r.ids).toHaveLength(90);
    expect(new Set(r.ids).size).toBe(90);
    expect(r.ids.slice(0, 45).every((id) => id.startsWith("b"))).toBe(true);
    expect(r.ids.slice(45).every((id) => id.startsWith("z"))).toBe(true);
    expect(r.ids.filter((id) => id.startsWith("b1")).length).toBe(27); // 60 / 100 of 45
    expect(r.repeats).toBe(0);
    expect(pickQuestions(p, { kind: "mock", sections: BIOLOGY_MOCK_PATTERN.sections }, seededRng(1)).ids).toEqual(r.ids);
  });

  it("builds the full paper in NTA order: Physics, Chemistry, Botany, Zoology", () => {
    const full = pool([
      ["zoology", "z1", 50],
      ["botany", "b1", 50],
      ["chemistry", "c1", 50],
      ["physics", "p1", 30],
    ]);
    const r = pickQuestions(full, { kind: "mock", sections: NEET_UG_PATTERN.sections }, seededRng(4));
    expect(r.ids).toHaveLength(165);
    expect(r.shortBy).toBe(15); // only 30 Physics questions
    expect(r.ids.slice(0, 30).every((id) => id.startsWith("p1"))).toBe(true);
    expect(r.ids.slice(30, 75).every((id) => id.startsWith("c1"))).toBe(true);
    expect(r.ids.slice(75, 120).every((id) => id.startsWith("b1"))).toBe(true);
    expect(r.ids.slice(120).every((id) => id.startsWith("z1"))).toBe(true);
  });

  it("uses only the chosen chapters and avoids questions already seen", () => {
    const r = pickQuestions(p, { kind: "chapter", chapterIds: ["z1"], count: 40 }, seededRng(2));
    expect(r.ids).toHaveLength(40);
    expect(r.ids.every((id) => id.startsWith("z1-"))).toBe(true);
    expect(r.repeats).toBe(0);
    expect(r.ids.some((id) => ["z1-0", "z1-1", "z1-9"].includes(id))).toBe(false);
  });

  it("falls back to seen questions, then reports what is missing", () => {
    const r = pickQuestions(p, { kind: "chapter", chapterIds: ["z1"], count: 60 }, seededRng(3));
    expect(r.ids).toHaveLength(50);
    expect(r.repeats).toBe(10);
    expect(r.shortBy).toBe(10);
  });
});

it("JEE Advanced test: chapters in turn, unseen first", async () => {
  const { pickAdvanced } = await import("./testBuilder");
  const pool = [["a1", "x"], ["a2", "x"], ["a3", "x"], ["b1", "y"]].map(([id, chapter_id]) => ({ id, chapter_id }));
  expect(pickAdvanced(pool, new Set(["a1"]), 3)).toEqual(["a2", "b1", "a3"]);
  expect(pickAdvanced(pool, new Set(), 10)).toHaveLength(4);
  expect(pickAdvanced([], new Set(), 5)).toEqual([]);
});
