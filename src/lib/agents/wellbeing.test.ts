import { describe, expect, it } from "vitest";
import { wellbeingNudge, type ActivityDay } from "./wellbeing";

const days = (pattern: boolean[]): ActivityDay[] =>
  pattern.map((active, i) => ({ day: `2026-11-${String(i + 1).padStart(2, "0")}`, active }));

describe("wellbeingNudge", () => {
  it("nothing when activity is steady", () => {
    expect(wellbeingNudge(days(Array(21).fill(true).map((_, i) => i % 7 !== 6)), [])).toBe("none");
  });

  it("suggests a rest day after a long streak", () => {
    expect(wellbeingNudge(days(Array(21).fill(true)), [])).toBe("restDay");
  });

  it("comes back gently after a sudden stop", () => {
    const pattern = [...Array(11).fill(false), true, true, true, true, true, false, false, false, false, false];
    expect(wellbeingNudge(days(pattern), [])).toBe("comeBack");
  });

  it("flags a score dip across the last three tests", () => {
    const scores = [80, 78, 82, 60, 58, 62].map((percent, i) => ({ at: `2026-11-0${i + 1}T10:00:00Z`, percent }));
    expect(wellbeingNudge(days(Array(21).fill(false)), scores)).toBe("scoreDip");
  });

  it("no dip when recent scores hold up", () => {
    const scores = [80, 78, 82, 79, 81, 80].map((percent, i) => ({ at: `2026-11-0${i + 1}T10:00:00Z`, percent }));
    expect(wellbeingNudge(days(Array(21).fill(false)), scores)).toBe("none");
  });

  it("needs five tests before judging scores", () => {
    const scores = [80, 40].map((percent, i) => ({ at: `2026-11-0${i + 1}T10:00:00Z`, percent }));
    expect(wellbeingNudge(days(Array(21).fill(false)), scores)).toBe("none");
  });
});
