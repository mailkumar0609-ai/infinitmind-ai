import { describe, expect, it } from "vitest";
import {
  answerMatches,
  applyLineEvent,
  bookOrder,
  coverageByChapter,
  coverageByTier,
  highYieldShare,
  linePriority,
  lineStatus,
  parseBudget,
  repeatPackOrder,
  type CoverageRow,
} from "./lines";

const d = (s: string) => new Date(`${s}T10:00:00Z`);

describe("line mastery", () => {
  it("needs two correct answers at least 3 days apart", () => {
    let s = applyLineEvent(undefined, true, d("2026-10-01"));
    expect(lineStatus(s, d("2026-10-01"))).toBe("practised");
    s = applyLineEvent(s, true, d("2026-10-02")); // too soon
    expect(s.masteredAt).toBeNull();
    s = applyLineEvent(s, true, d("2026-10-04"));
    expect(s.masteredAt).toBe(d("2026-10-04").toISOString());
    expect(lineStatus(s, d("2026-10-10"))).toBe("mastered");
    expect(s.correctCount).toBe(3);
  });

  it("a wrong answer resets the streak; mastery fades after 30 days without revision", () => {
    let s = applyLineEvent(undefined, true, d("2026-09-01"));
    s = applyLineEvent(s, true, d("2026-09-05"));
    expect(lineStatus(s, d("2026-10-06"))).toBe("fading");
    s = applyLineEvent(s, true, d("2026-10-06")); // revised: fresh again
    expect(lineStatus(s, d("2026-10-07"))).toBe("mastered");
    s = applyLineEvent(s, false, d("2026-10-08"));
    expect(lineStatus(s, d("2026-10-08"))).toBe("practised");
    expect(s.firstCorrectAt).toBeNull();
    s = applyLineEvent(s, true, d("2026-10-09"));
    s = applyLineEvent(s, true, d("2026-10-10"));
    expect(s.masteredAt).toBeNull(); // the new streak is only 1 day old
    expect(lineStatus(undefined, d("2026-10-10"))).toBe("unseen");
  });
});

describe("coverage", () => {
  const rows: CoverageRow[] = [
    { chapter_id: "a", tier: "gold", total: 10, practised: 6, mastered: 4, fading: 1 },
    { chapter_id: "a", tier: "high", total: 30, practised: 10, mastered: 6, fading: 0 },
    { chapter_id: "b", tier: "high", total: 10, practised: 0, mastered: 0, fading: 0 },
    { chapter_id: "b", tier: "rest", total: 50, practised: 5, mastered: 5, fading: 0 },
  ];
  it("sums per tier and computes high-yield share", () => {
    const t = coverageByTier(rows);
    expect(t.find((x) => x.tier === "gold")).toMatchObject({ total: 10, mastered: 4, share: 0.4 });
    expect(t.find((x) => x.tier === "high")).toMatchObject({ total: 40, mastered: 6 });
    expect(highYieldShare(t)).toBeCloseTo(10 / 50);
  });
  it("sums per chapter", () => {
    expect(coverageByChapter(rows)).toEqual([
      { chapterId: "a", highYieldTotal: 40, highYieldMastered: 10, allTotal: 40, allMastered: 10, fading: 1 },
      { chapterId: "b", highYieldTotal: 10, highYieldMastered: 0, allTotal: 60, allMastered: 5, fading: 0 },
    ]);
  });
  it("prioritises gold, and lines that slipped", () => {
    expect(linePriority("gold", "unseen")).toBeGreaterThan(linePriority("high", "fading"));
    expect(linePriority("high", "fading")).toBeGreaterThan(linePriority("high", "unseen"));
    expect(linePriority("gold", "mastered")).toBe(0);
  });
});

describe("answerMatches", () => {
  it("is forgiving about form, strict about the word", () => {
    expect(answerMatches(" Plasmids ", "plasmid")).toBe(true);
    expect(answerMatches("photo-respiration", "photorespiration")).toBe(true);
    expect(answerMatches("photorespiraton", "photorespiration")).toBe(true); // one typo, long word
    expect(answerMatches("mitochondria", "ribosome")).toBe(false);
    expect(answerMatches("ATP", "ADP")).toBe(false); // short words must be exact
    expect(answerMatches("", "plasmid")).toBe(false);
  });
});

describe("reading order helpers", () => {
  it("accepts only the offered budgets", () => {
    expect(parseBudget("5")).toBe(5);
    expect(parseBudget(["25"])).toBe(25);
    expect(parseBudget("50")).toBe(10);
    expect(parseBudget(undefined)).toBe(10);
  });
  it("sorts lines in book order with numeric sections", () => {
    const xs = [
      { chunkId: "bio11-ch08-s8.5.10-p1", seq: 1 },
      { chunkId: "bio11-ch08-s8.5.4-p2", seq: 1 },
      { chunkId: "bio11-ch08-s8.5.4-p1", seq: 3 },
      { chunkId: "bio11-ch08-s8.5.4-p1", seq: 1 },
    ].sort(bookOrder);
    expect(xs.map((x) => `${x.chunkId}#${x.seq}`)).toEqual([
      "bio11-ch08-s8.5.4-p1#1",
      "bio11-ch08-s8.5.4-p1#3",
      "bio11-ch08-s8.5.4-p2#1",
      "bio11-ch08-s8.5.10-p1#1",
    ]);
  });
  it("repeat pack drops mastered lines, puts fading first, then reading rank", () => {
    const out = repeatPackOrder([
      { id: "a", status: "unseen" as const, rank: 1 },
      { id: "b", status: "mastered" as const, rank: 2 },
      { id: "c", status: "fading" as const, rank: 50 },
      { id: "d", status: "unseen" as const, rank: null },
      { id: "e", status: "practised" as const, rank: 9 },
    ]);
    expect(out.map((x) => x.id)).toEqual(["c", "e", "a", "d"]);
  });
});
