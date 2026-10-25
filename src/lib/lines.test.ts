import { describe, expect, it } from "vitest";
import {
  CHUNK_ID_RE,
  HOT_PARAGRAPH_BACKTEST,
  answerMatches,
  MEMORY,
  applyLineEvent,
  bookOrder,
  dueAt,
  recall,
  reviewQueue,
  stateFromRow,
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

describe("memory model", () => {
  it("grows stability when a line is recalled on time, and masters it once it lasts three weeks", () => {
    let s = applyLineEvent(undefined, true, d("2026-10-01"));
    expect(s.stabilityDays).toBe(2);
    expect(lineStatus(s, d("2026-10-01"))).toBe("practised");
    expect(dueAt(s)?.toISOString()).toBe(d("2026-10-03").toISOString());
    s = applyLineEvent(s, true, d("2026-10-03")); // on time: ×2.5
    expect(s.stabilityDays).toBeCloseTo(5);
    s = applyLineEvent(s, true, d("2026-10-08"));
    expect(s.stabilityDays).toBeCloseTo(12.5);
    expect(s.masteredAt).toBeNull();
    s = applyLineEvent(s, true, d("2026-10-20")); // ~on time again → 31 days ≥ 21
    expect(s.stabilityDays).toBeGreaterThan(21);
    expect(s.masteredAt).toBe(d("2026-10-20").toISOString());
    expect(lineStatus(s, d("2026-11-01"))).toBe("mastered");
    expect(s.reps).toBe(4);
  });

  it("cramming barely helps; remembering late helps more (spacing effect)", () => {
    const base = applyLineEvent(undefined, true, d("2026-10-01"));
    const sameDay = applyLineEvent(base, true, new Date(d("2026-10-01").getTime() + 3_600_000));
    expect(sameDay.stabilityDays! / base.stabilityDays!).toBeLessThan(1.2);
    const late = applyLineEvent(base, true, d("2026-10-07"));
    expect(late.stabilityDays! / base.stabilityDays!).toBe(MEMORY.maxFactor);
  });

  it("a wrong answer cuts stability and removes mastery; mastered lines fade without revision", () => {
    let s = applyLineEvent(undefined, true, d("2026-09-01"));
    s = { ...s, stabilityDays: 30, masteredAt: d("2026-09-01").toISOString() };
    expect(lineStatus(s, d("2026-09-20"))).toBe("mastered");
    expect(lineStatus(s, d("2026-11-15"))).toBe("fading"); // recall fell below 80%
    expect(recall(s, d("2026-10-01"))).toBeCloseTo(0.9, 5); // exactly one stability later
    const w = applyLineEvent(s, false, d("2026-09-20"));
    expect(w.stabilityDays).toBeCloseTo(9);
    expect(w.masteredAt).toBeNull();
    expect(w.lapses).toBe(1);
    expect(lineStatus(w, d("2026-09-20"))).toBe("practised");
    expect(applyLineEvent(undefined, false, d("2026-09-20")).stabilityDays).toBe(MEMORY.firstWrong);
  });

  it("reads old rows saved before the model existed", () => {
    const legacy = stateFromRow({
      line_id: "x",
      correct_count: 2,
      wrong_count: 0,
      first_correct_at: "2026-10-01T10:00:00.000Z",
      last_correct_at: "2026-10-04T10:00:00.000Z",
      last_wrong_at: null,
      mastered_at: "2026-10-04T10:00:00.000Z",
    });
    expect(legacy.stabilityDays).toBe(MEMORY.masteredStability);
    expect(legacy.lastReviewAt).toBe("2026-10-04T10:00:00.000Z");
    expect(legacy.reps).toBe(2);
  });

  it("priority still puts gold before high and drops mastered lines", () => {
    expect(linePriority("high", "fading")).toBeGreaterThan(linePriority("high", "unseen"));
    expect(linePriority("gold", "mastered")).toBe(0);
  });
});

describe("reviewQueue", () => {
  const now = d("2026-10-10");
  const st = (stability: number, daysAgo: number) => ({
    ...applyLineEvent(undefined, true, new Date(now.getTime() - daysAgo * 86_400_000)),
    stabilityDays: stability,
  });
  it("due lines first (most at risk), then new ones up to the daily cap; not-yet-due lines wait", () => {
    const q = reviewQueue(
      [
        { item: "notDue", tier: "gold" as const, state: st(10, 2), rank: 1 },
        { item: "dueHigh", tier: "high" as const, state: st(2, 3), rank: 5 },
        { item: "veryDueGold", tier: "gold" as const, state: st(2, 10), rank: 9 },
        { item: "newHigh", tier: "high" as const, state: undefined, rank: 2 },
        { item: "newGold", tier: "gold" as const, state: undefined, rank: 7 },
        { item: "newGold2", tier: "gold" as const, state: undefined, rank: 8 },
      ],
      now,
      2,
    );
    expect(q.map((x) => x.item)).toEqual(["veryDueGold", "dueHigh", "newGold", "newGold2"]);
    expect(q[2].status).toBe("unseen");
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
  it("accepts NCERT paragraph ids only", () => {
    expect(CHUNK_ID_RE.test("bio11-ch17-s17.5-p1")).toBe(true);
    expect(CHUNK_ID_RE.test("che12-x07-s7.1-p2")).toBe(true);
    expect(CHUNK_ID_RE.test("bio11-ch17-s17.5")).toBe(false);
    expect(CHUNK_ID_RE.test("bio11-ch17-s17.5-p1' or 1=1")).toBe(false);
  });
  it("hot-paragraph track record is a share of the questions and of NCERT", () => {
    for (const r of Object.values(HOT_PARAGRAPH_BACKTEST)) {
      expect(r.held).toBeGreaterThan(r.ncert);
      expect(r.held).toBeLessThanOrEqual(100);
    }
  });
});
