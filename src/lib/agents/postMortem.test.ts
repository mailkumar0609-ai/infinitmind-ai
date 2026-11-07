import { describe, expect, it } from "vitest";
import { postMortem, type PmQuestion } from "./postMortem";

const q = (id: string, outcome: PmQuestion["outcome"], sec: number | null, p: number | null = null, mistake: PmQuestion["mistake"] = null): PmQuestion => ({ questionId: id, chapterId: "c", outcome, timeTakenSec: sec, mistake, pCorrect: p });

describe("mock post-mortem", () => {
  it("kinds: careless, time sink, guess, concept, easy skip; right answers and hard blanks are left out", () => {
    const pm = postMortem([
      q("careless", "wrong", 60, 0.85),
      q("sink", "wrong", 300),
      q("guess", "wrong", 8),
      q("concept", "wrong", 70, 0.3),
      q("easyskip", "unattempted", null, 0.75),
      q("hardskip", "unattempted", null, 0.2),
      q("right", "correct", 50),
      q("coach-careless", "wrong", 60, null, "careless"),
    ]);
    const kinds = Object.fromEntries(pm.items.map((i) => [i.questionId, i.kind]));
    expect(kinds).toEqual({ careless: "careless", sink: "time_sink", guess: "guess", concept: "concept", easyskip: "easy_skip", "coach-careless": "careless" });
  });
  it("ranked by marks that can be won back; at most 10; the rest counted", () => {
    const qs = [...Array.from({ length: 12 }, (_, i) => q(`w${i}`, "wrong", 60, 0.3)), q("easy", "wrong", 60, 0.9)];
    const pm = postMortem(qs);
    expect(pm.items).toHaveLength(10);
    expect(pm.items[0]).toMatchObject({ questionId: "easy", kind: "careless" });
    expect(pm.items[0].marks).toBeGreaterThan(pm.items[1].marks);
    expect(pm.rest).toBe(3);
    expect(pm.winBack).toBe(Math.round(pm.items.reduce((a, i) => a + i.marks, 0)));
  });
  it("a perfect mock has nothing to review", () => {
    expect(postMortem([q("a", "correct", 40)])).toMatchObject({ items: [], winBack: 0, rest: 0 });
  });
});
