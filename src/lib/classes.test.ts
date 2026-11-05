import { describe, expect, it } from "vitest";
import { classSummary, newJoinCode, normaliseCode } from "./classes";

describe("classes", () => {
  it("join codes are 6 safe characters; input is normalised", () => {
    expect(newJoinCode()).toMatch(/^[A-HJ-NP-Z2-9]{6}$/);
    expect(normaliseCode(" ab-c12x9 ")).toBe("ABC12X");
  });
  it("shows nothing below 5 members", () => {
    const s = classSummary(Array(4).fill({ missionsDone: 3, mastery: { Optics: 0.2 }, slip: "sign" }));
    expect(s.hidden).toBe(true);
    expect(s.weakest).toEqual([]);
  });
  it("only shares concepts and slips that 3+ students have", () => {
    const m = (missionsDone: number, mastery: Record<string, number>, slip: string | null) => ({ missionsDone, mastery, slip });
    const s = classSummary([
      m(5, { Optics: 0.2, Cell: 0.9 }, "sign"),
      m(0, { Optics: 0.4 }, "sign"),
      m(2, { Optics: 0.3, Cell: 0.8 }, "sign"),
      m(1, { Rare: 0.1 }, "pi"),
      m(2, {}, null),
    ]);
    expect(s.hidden).toBe(false);
    expect(s.weakest).toEqual([{ name: "Optics", avg: 30, students: 3 }]);
    expect(s.slips).toEqual([{ slip: "sign", students: 3 }]);
    expect(s.activeShare).toBe(80);
    expect(s.avgMissions).toBe(2);
  });
});
