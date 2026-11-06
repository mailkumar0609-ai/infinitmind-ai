import { describe, expect, it } from "vitest";
import { dueRetests, pickExample, pickRetestQuestions, pickTeachLines, type TeachInput, type Tier } from "./teachFirst";

const lines: Record<string, { chapterId: string; tier: Tier; asked: number }> = {
  L1: { chapterId: "bio12-ch05", tier: "gold", asked: 6 },
  L2: { chapterId: "bio12-ch05", tier: "core", asked: 1 },
  L3: { chapterId: "bio12-ch05", tier: "high", asked: 3 },
  L4: { chapterId: "bio12-ch05", tier: "rest", asked: 0 },
  L9: { chapterId: "phy11-ch04", tier: "gold", asked: 9 },
};
const base: TeachInput = {
  today: "2026-11-10",
  focusChapters: ["bio12-ch05"],
  wrongs: [
    { questionId: "q1", chapterId: "bio12-ch05", chosen: "B", day: "2026-11-08" },
    { questionId: "q2", chapterId: "bio12-ch05", chosen: "C", day: "2026-11-09" },
    { questionId: "q3", chapterId: "phy11-ch04", chosen: "A", day: "2026-11-09" },
  ],
  linesOfQuestion: new Map([
    ["q1", [{ lineId: "L2", tier: "core" }]],
    ["q2", [{ lineId: "L2", tier: "core" }, { lineId: "L3", tier: "high" }]],
    ["q3", [{ lineId: "L9", tier: "gold" }]],
  ]),
  lineFacts: new Map(Object.entries(lines)),
  statusOf: () => "practised",
  chapterLines: ["L1", "L2", "L3", "L4"],
  taught: new Map(),
};

describe("pickTeachLines", () => {
  it("the lines behind the student's own mistakes come first, most missed first; then the most-asked lines", () => {
    expect(pickTeachLines(base)).toEqual([
      { lineId: "L2", missed: 2 },
      { lineId: "L3", missed: 1 },
      { lineId: "L1", missed: 0 },
    ]);
  });
  it("only today's focus chapters; mastered and recently taught lines wait; 'rest' lines never fill in", () => {
    const r = pickTeachLines({ ...base, statusOf: (id) => (id === "L1" ? "mastered" : "practised"), taught: new Map([["L3", "2026-11-08"]]) });
    expect(r.map((l) => l.lineId)).toEqual(["L2"]);
    expect(pickTeachLines({ ...base, wrongs: [], chapterLines: ["L4"] })).toEqual([]);
  });
  it("old mistakes (over 30 days) do not count", () => {
    const old = { ...base, wrongs: base.wrongs.map((w) => ({ ...w, day: "2026-09-01" })) };
    expect(pickTeachLines(old).map((l) => l.missed)).toEqual([0, 0, 0]);
  });
});

describe("pickExample", () => {
  it("the newest own mistake on a taught line, with the line it comes from", () => {
    expect(pickExample(base, [{ lineId: "L3", missed: 1 }])).toEqual({ questionId: "q2", chosen: "C", lineId: "L3" });
    expect(pickExample(base, [{ lineId: "L1", missed: 0 }])).toEqual({ questionId: "q2", chosen: "C", lineId: null });
    expect(pickExample({ ...base, wrongs: [] }, [])).toBeNull();
  });
});

describe("re-check three days later", () => {
  it("lines taught 3–6 days ago and not yet re-checked", () => {
    const taught = new Map([
      ["A", "2026-11-07"],
      ["B", "2026-11-08"],
      ["C", "2026-11-03"],
      ["D", "2026-11-06"],
    ]);
    expect(dueRetests(taught, new Set(["D"]), "2026-11-10")).toEqual(["A"]);
  });
  it("fresh questions only, one per line, at most two", () => {
    const qs = new Map([
      ["A", ["a1", "a2"]],
      ["B", ["b1"]],
      ["C", ["c1"]],
    ]);
    expect(pickRetestQuestions(["A", "B", "C"], qs, new Set(["a1"]), new Set())).toEqual([
      { questionId: "a2", lineId: "A" },
      { questionId: "b1", lineId: "B" },
    ]);
    expect(pickRetestQuestions(["A"], qs, new Set(["a1", "a2"]), new Set())).toEqual([]);
  });
});
