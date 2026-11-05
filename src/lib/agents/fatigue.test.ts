import { describe, expect, it } from "vitest";
import { breakAfter } from "./fatigue";

const make = (from: number, to: number, n: number, rightShare: number) =>
  Array.from({ length: n }, (_, i) => ({ minute: from + ((to - from) * i) / n, correct: (i * 7) % 10 < Math.round(10 * rightShare) }));

describe("fatigue", () => {
  it("clear drop after 30 minutes → break after 30", () => {
    expect(breakAfter([...make(0, 30, 30, 0.8), ...make(30, 60, 30, 0.5)])).toBe(30);
  });
  it("no drop, or too few answers → no break", () => {
    expect(breakAfter([...make(0, 30, 30, 0.7), ...make(30, 60, 30, 0.68)])).toBeNull();
    expect(breakAfter(make(0, 30, 10, 0.9))).toBeNull();
  });
});
