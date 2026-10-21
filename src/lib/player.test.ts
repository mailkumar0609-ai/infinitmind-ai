import { describe, expect, it } from "vitest";
import {
  answeredCount,
  clampVisitSeconds,
  deadlineOf,
  formatClock,
  isOptionLabel,
  paletteCounts,
  paletteStatus,
  queueSave,
  secondsLeft,
  sectionsOf,
  type PendingSave,
} from "./player";
import { BIOLOGY_PYQ_PATTERN, getPattern, maxScore, totalQuestions } from "@/config/neetPattern";

describe("palette (NTA colours)", () => {
  it("maps each response state to a palette status", () => {
    expect(paletteStatus(undefined)).toBe("not-visited");
    expect(paletteStatus({ chosen: null, marked: false })).toBe("not-answered");
    expect(paletteStatus({ chosen: "B", marked: false })).toBe("answered");
    expect(paletteStatus({ chosen: null, marked: true })).toBe("marked");
    expect(paletteStatus({ chosen: "C", marked: true })).toBe("answered-marked");
  });

  it("counts statuses and the answers that will be marked", () => {
    const ids = ["q1", "q2", "q3", "q4", "q5"];
    const r = { q1: { chosen: "A" as const, marked: false }, q2: { chosen: null, marked: false }, q3: { chosen: "D" as const, marked: true }, q4: { chosen: null, marked: true } };
    expect(paletteCounts(ids, r)).toEqual({ "not-visited": 1, "not-answered": 1, answered: 1, marked: 1, "answered-marked": 1 });
    expect(answeredCount(ids, r)).toBe(2);
  });
});

describe("sections", () => {
  it("groups Botany then Zoology in paper order", () => {
    expect(sectionsOf(["botany", "botany", "zoology", "zoology", "botany"])).toEqual([
      { subject: "botany", indexes: [0, 1, 4] },
      { subject: "zoology", indexes: [2, 3] },
    ]);
  });
});

describe("timer", () => {
  it("computes the deadline and time left from the server clock", () => {
    const deadline = deadlineOf("2026-10-21T10:00:00.000Z", 90);
    expect(deadline).toBe("2026-10-21T11:30:00.000Z");
    const now = Date.parse("2026-10-21T10:00:00Z");
    expect(secondsLeft(deadline, now, 0)).toBe(5400);
    // client clock 30 s behind the server → 30 s less left
    expect(secondsLeft(deadline, now, 30_000)).toBe(5370);
    expect(secondsLeft(deadline, now + 10 * 3600_000, 0)).toBe(0);
  });

  it("formats the clock", () => {
    expect(formatClock(5400)).toBe("1:30:00");
    expect(formatClock(59)).toBe("00:59");
    expect(formatClock(0)).toBe("00:00");
  });
});

describe("save queue", () => {
  it("keeps the latest state per question and adds up time", () => {
    let q = new Map<string, PendingSave>();
    q = queueSave(q, { questionId: "q1", chosen: "A", marked: false, addSeconds: 20 });
    q = queueSave(q, { questionId: "q1", chosen: "C", marked: true, addSeconds: 15 });
    q = queueSave(q, { questionId: "q2", chosen: null, marked: false, addSeconds: 5 });
    expect(q.get("q1")).toEqual({ questionId: "q1", chosen: "C", marked: true, addSeconds: 35 });
    expect(q.size).toBe(2);
  });

  it("caps seconds per visit and ignores nonsense", () => {
    expect(clampVisitSeconds(-5)).toBe(0);
    expect(clampVisitSeconds(Number.NaN)).toBe(0);
    expect(clampVisitSeconds(12.6)).toBe(13);
    expect(clampVisitSeconds(99_999)).toBe(600);
  });

  it("accepts only A–D as answers", () => {
    expect(["A", "B", "C", "D"].every(isOptionLabel)).toBe(true);
    expect(isOptionLabel("E")).toBe(false);
    expect(isOptionLabel(null)).toBe(false);
  });
});

describe("past-paper pattern", () => {
  it("is in config with NEET marking", () => {
    expect(getPattern("biology-pyq")).toBe(BIOLOGY_PYQ_PATTERN);
    expect(getPattern("nope")).toBeNull();
    expect(BIOLOGY_PYQ_PATTERN.marking).toMatchObject({ correct: 4, wrong: -1, unattempted: 0 });
    expect(totalQuestions(BIOLOGY_PYQ_PATTERN)).toBe(90);
    expect(maxScore(BIOLOGY_PYQ_PATTERN)).toBe(360);
  });
});
