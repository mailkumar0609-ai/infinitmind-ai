import { describe, expect, it } from "vitest";
import { expectedRight, pCorrect, skipInMission, twinBonus, zoneScore, ZONE_WEIGHT } from "./twin";

describe("twin", () => {
  it("P(correct) is 50% when ability equals difficulty and rises with ability", () => {
    expect(pCorrect(0, 0)).toBeCloseTo(0.5);
    expect(pCorrect(1, 0)).toBeGreaterThan(pCorrect(0, 0));
  });
  it("zone score peaks at 70% and is 0 at the extremes", () => {
    expect(zoneScore(0.7)).toBeCloseTo(1);
    expect(zoneScore(0)).toBe(0);
    expect(zoneScore(1)).toBe(0);
    expect(zoneScore(0.95)).toBeLessThan(zoneScore(0.6));
  });
  it("no estimate → no bonus; a well-matched question gets the full bonus", () => {
    expect(twinBonus(null, { difficulty: 0, flag: null })).toBe(0);
    expect(twinBonus(0, undefined)).toBe(0);
    expect(twinBonus(Math.log(0.7 / 0.3), { difficulty: 0, flag: null })).toBeCloseTo(ZONE_WEIGHT);
  });
  it("skips likely broken and too-easy questions only", () => {
    expect(skipInMission({ difficulty: 0, flag: "negative_discrimination" })).toBe(true);
    expect(skipInMission({ difficulty: 0, flag: "too_easy" })).toBe(true);
    expect(skipInMission({ difficulty: 0, flag: "too_hard" })).toBe(false);
    expect(skipInMission(undefined)).toBe(false);
  });
  it("expected right needs at least 5 estimated questions", () => {
    const stats = new Map(["a", "b", "c", "d", "e"].map((id) => [id, { difficulty: 0, flag: null }]));
    expect(expectedRight(0, ["a", "b", "c", "d", "e"], stats)).toEqual({ right: 3, of: 5 });
    expect(expectedRight(0, ["a", "b"], stats)).toBeNull();
    expect(expectedRight(null, ["a"], stats)).toBeNull();
  });
});
