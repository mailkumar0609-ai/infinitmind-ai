import { describe, expect, it } from "vitest";
import { JEE_MAIN_RESULTS, JEE_MARKS_ANCHORS } from "@/config/jeeRank";
import { JEE_MARKS_MIN, percentileFromMarks, rankFromMarks, rankFromPercentile, showPercentile } from "./jeeRank";

describe("percentile to rank", () => {
  it("holds NTA's own 2026 count at the General cut-off, and stays near the simple formula", () => {
    const r = rankFromPercentile(93.4123549)!;
    expect(r.best).toBeLessThanOrEqual(96_873);
    expect(r.worst).toBeGreaterThanOrEqual(96_873);
    expect(r.worst / r.best).toBeLessThan(1.1);
    const top = rankFromPercentile(99)!;
    expect(top.best).toBeLessThan(15_385);
    expect(top.worst).toBeGreaterThan(15_385);
  });
  it("gives rank 1 for 100 and nothing for impossible values", () => {
    expect(rankFromPercentile(100)).toEqual({ best: 1, mid: 1, worst: 1 });
    for (const x of [101, -1, Number("x")]) expect(rankFromPercentile(x)).toBeNull();
  });
  it("starts from the newest year", () => expect(JEE_MAIN_RESULTS[0].year).toBe(Math.max(...JEE_MAIN_RESULTS.map((r) => r.year))));
});

describe("marks to percentile and rank", () => {
  it("has rising anchors and covers what NTA said (99 percentile: 165 to 196 marks)", () => {
    for (let i = 1; i < JEE_MARKS_ANCHORS.length; i++) for (const c of [0, 1, 2] as const) expect(JEE_MARKS_ANCHORS[i][c]).toBeLessThan(JEE_MARKS_ANCHORS[i - 1][c]);
    expect(percentileFromMarks(165)!.high).toBeGreaterThanOrEqual(99);
    expect(percentileFromMarks(196)!.low).toBeLessThanOrEqual(99);
  });
  it("is always a range, better marks never give a worse rank", () => {
    let last = Infinity;
    for (let m = JEE_MARKS_MIN; m <= 300; m++) {
      const r = rankFromMarks(m)!;
      expect(r.pLow).toBeLessThanOrEqual(r.pHigh);
      expect(r.best).toBeLessThanOrEqual(r.mid);
      expect(r.mid).toBeLessThanOrEqual(r.worst);
      expect(r.worst).toBeLessThanOrEqual(last);
      last = r.worst;
    }
  });
  it("says nothing under the lowest known marks", () => {
    for (const m of [JEE_MARKS_MIN - 1, 0, -20, 301, Number("x")]) expect(rankFromMarks(m)).toBeNull();
    expect(rankFromMarks(280, 320)).not.toBeNull();
  });
  it("never rounds up to 100", () => expect([showPercentile(99.999), showPercentile(98.27), showPercentile(100)]).toEqual(["99.99", "98.2", "100"]));
});
