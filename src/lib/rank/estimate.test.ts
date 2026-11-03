import { describe, expect, it } from "vitest";
import { rankForScore, rankRange, roundRank } from "./estimate";
import { RANK_ANCHORS } from "@/config/neetRank";

describe("rankForScore", () => {
  it("returns the official count at each anchor", () => {
    for (const [score, count] of RANK_ANCHORS) expect(rankForScore(score)).toBe(count);
  });

  it("gets worse as the score falls, and stays between neighbouring anchors", () => {
    let prev = 0;
    for (let s = 715; s >= 177; s -= 7) {
      const r = rankForScore(s)!;
      expect(r).toBeGreaterThanOrEqual(prev);
      prev = r;
    }
    const r620 = rankForScore(620)!;
    expect(r620).toBeGreaterThan(1_492);
    expect(r620).toBeLessThan(10_160);
  });

  it("top score is rank 1; below qualifying is null", () => {
    expect(rankForScore(720)).toBe(1);
    expect(rankForScore(176)).toBeNull();
    expect(rankForScore(Number.NaN)).toBeNull();
  });
});

describe("rankRange", () => {
  it("rounds to two significant figures and orders best before worst", () => {
    const r = rankRange(600, 650)!;
    expect(r.best).toBe(roundRank(1_492));
    expect(r.worst).toBe(roundRank(10_160));
    expect(r.best).toBeLessThan(r.worst!);
  });

  it("marks a low end below qualifying as null", () => {
    expect(rankRange(150, 300)?.worst).toBeNull();
    expect(rankRange(100, 150)).toBeNull();
  });
});
