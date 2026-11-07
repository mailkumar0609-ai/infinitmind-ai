import { describe, expect, it } from "vitest";
import { memoryCount, memoryPicks, withMemoryChecks } from "./memory";
import type { LineState, Tier } from "@/lib/lines";

const now = new Date("2026-11-07T06:00:00Z");
const daysAgo = (d: number) => new Date(now.getTime() - d * 86_400_000).toISOString();
const st = (stability: number, reviewedDaysAgo: number, reps = 2): LineState =>
  ({ correctCount: 1, wrongCount: 0, lastCorrectAt: daysAgo(reviewedDaysAgo), lastWrongAt: null, masteredAt: null, stabilityDays: stability, lastReviewAt: daysAgo(reviewedDaysAgo), reps, lapses: 0 }) as LineState;
const ql = (pairs: [string, string, Tier][]) => {
  const m = new Map<string, { lineId: string; tier: Tier }[]>();
  for (const [q, l, tier] of pairs) m.set(q, [...(m.get(q) ?? []), { lineId: l, tier }]);
  return m;
};

describe("memoryCount: a few memory checks in every mission", () => {
  it("20% of a normal mission (2–5), 1 on light days, more in the last 60 days before NEET, none for an empty mission", () => {
    expect(memoryCount(15, {})).toBe(3);
    expect(memoryCount(25, {})).toBe(5);
    expect(memoryCount(40, {})).toBe(5);
    expect(memoryCount(10, {})).toBe(1);
    expect(memoryCount(25, { light: true })).toBe(1);
    expect(memoryCount(25, { daysToExam: 30 })).toBe(8);
    expect(memoryCount(0, {})).toBe(0);
  });
});

describe("memoryPicks: the facts closest to being forgotten, as questions", () => {
  const questionLines = ql([
    ["q1", "gold-fading", "gold"], ["q2", "gold-fading", "gold"],
    ["q3", "core-fading", "core"],
    ["q4", "fresh", "gold"],
    ["q5", "rest-fading", "rest"],
  ]);
  const lines = new Map<string, LineState>([
    ["gold-fading", st(2, 6)], // recall 0.9^3 ≈ 0.73
    ["core-fading", st(2, 6)],
    ["fresh", st(10, 1)], // recall ≈ 0.99: not due
    ["rest-fading", st(1, 10)], // recall ≈ 0.35
    ["never", { ...st(2, 6), reps: 0 }],
  ]);
  it("only practised lines below 90% recall; weighted by NEET importance × forgetting; unseen question first", () => {
    const p = memoryPicks({ now, count: 5, lines, questionLines, seen: new Set(["q1"]), inMission: new Set() });
    expect(p.map((x) => x.lineId)).toEqual(["gold-fading", "rest-fading", "core-fading"]);
    expect(p[0]).toMatchObject({ questionId: "q2", recall: 0.73 });
    expect(p.map((x) => x.lineId)).not.toContain("fresh");
  });
  it("never a question already in the mission; respects the count", () => {
    const p = memoryPicks({ now, count: 1, lines, questionLines, seen: new Set(), inMission: new Set(["q1", "q2"]) });
    expect(p.map((x) => x.lineId)).toEqual(["rest-fading"]);
  });
});

describe("withMemoryChecks: same mission size, protected questions kept", () => {
  it("replaces the last unprotected questions", () => {
    expect(withMemoryChecks(["a", "b", "c", "r1", "r2"], ["m1", "m2"], new Set(["r1", "r2"]))).toEqual(["a", "r1", "r2", "m1", "m2"]);
    expect(withMemoryChecks(["a", "m1"], ["m1"], new Set())).toEqual(["a", "m1"]);
  });
});
