import { describe, expect, it } from "vitest";
import { EMPTY_MEMORY, LIGHT_SIZE, MAKEUP_MAX, MAKEUP_PER_DAY, MAX_DAY, MOCK_DELAY_MAX, STEADY_CAP, mockCall, sizeCall, type SizeInput } from "./council";

const base: SizeInput = {
  today: "2026-11-10",
  size: 25,
  kind: "focus",
  goalSize: 25,
  health: "none",
  shortenedBy: null,
  yesterdayDone: true,
  memory: EMPTY_MEMORY,
  mockMoved: false,
};

describe("mockCall: a due mock moves for rest, never more than twice", () => {
  it("rest or a comeback moves it; a healthy day keeps it; the student's own extra mock always stays", () => {
    expect(mockCall({ mockDue: true, health: "restDay", memory: EMPTY_MEMORY, studentMock: false })).toMatchObject({ postpone: true, reasons: [{ key: "rsCnMockLater" }] });
    expect(mockCall({ mockDue: true, health: "comeBack", memory: EMPTY_MEMORY, studentMock: false }).postpone).toBe(true);
    expect(mockCall({ mockDue: true, health: "none", memory: EMPTY_MEMORY, studentMock: false })).toEqual({ postpone: false, reasons: [] });
    expect(mockCall({ mockDue: true, health: "restDay", memory: EMPTY_MEMORY, studentMock: true }).postpone).toBe(false);
  });
  it("after the limit the goal wins and says why", () => {
    const m = { ...EMPTY_MEMORY, mockDelayed: MOCK_DELAY_MAX };
    expect(mockCall({ mockDue: true, health: "restDay", memory: m, studentMock: false })).toMatchObject({ postpone: false, reasons: [{ key: "rsCnMockNow" }] });
  });
});

describe("sizeCall: health caps today, the goal gets the work back", () => {
  it("no disagreement → the Study Agent's size, nothing said", () => {
    expect(sizeCall(base)).toEqual({ size: 25, memory: EMPTY_MEMORY, reasons: [], disagreed: [] });
  });
  it("rest wins today and the shortfall becomes make-up", () => {
    const r = sizeCall({ ...base, health: "restDay" });
    expect(r.size).toBe(LIGHT_SIZE);
    expect(r.memory).toMatchObject({ makeup: 25 - LIGHT_SIZE, makeupSince: "2026-11-10" });
    expect(r.reasons[0]).toEqual({ key: "rsCnRest", vars: { g: 25, t: LIGHT_SIZE, d: 25 - LIGHT_SIZE } });
    expect(r.disagreed).toEqual([{ topic: "size", sides: ["goal:25", `wellbeing:${LIGHT_SIZE}`], decided: "wellbeing" }]);
  });
  it("falling scores hold the push at a steady size", () => {
    expect(sizeCall({ ...base, health: "scoreDip" })).toMatchObject({ size: STEADY_CAP, memory: { makeup: 25 - STEADY_CAP }, reasons: [{ key: "rsCnDip" }] });
    expect(sizeCall({ ...base, size: 20, goalSize: 20, health: "scoreDip" }).reasons).toEqual([]);
  });
  it("a comeback or a coordinator light day also owes the goal", () => {
    expect(sizeCall({ ...base, size: 10, shortenedBy: "comeback" })).toMatchObject({ size: 10, memory: { makeup: 15 }, reasons: [{ key: "rsCnComeback" }] });
    expect(sizeCall({ ...base, size: 10, shortenedBy: "light" })).toMatchObject({ size: 10, memory: { makeup: 15 }, reasons: [{ key: "rsCnLight" }] });
  });
  it("the student's pause wins with no make-up piling up", () => {
    const r = sizeCall({ ...base, size: 10, shortenedBy: "pause", memory: { ...EMPTY_MEMORY, makeup: 20, makeupSince: "2026-11-08" } });
    expect(r).toMatchObject({ size: 10, reasons: [{ key: "rsCnPause" }], memory: { makeup: 20 } });
  });
  it("good days pay it back, a little at a time and never above the daily maximum", () => {
    const owed = { ...EMPTY_MEMORY, makeup: 13, makeupSince: "2026-11-08" };
    const r = sizeCall({ ...base, memory: owed });
    expect(r).toMatchObject({ size: 25 + MAKEUP_PER_DAY, memory: { makeup: 13 - MAKEUP_PER_DAY }, reasons: [{ key: "rsCnRepay", vars: { n: MAKEUP_PER_DAY, left: 8 } }] });
    expect(sizeCall({ ...base, size: 28, memory: owed }).size).toBe(MAX_DAY);
    // not after a missed day, not while health asks for care
    expect(sizeCall({ ...base, memory: owed, yesterdayDone: false }).size).toBe(25);
    expect(sizeCall({ ...base, memory: owed, health: "scoreDip", size: 20, goalSize: 20 }).size).toBe(20);
    // the last bit clears the memory
    expect(sizeCall({ ...base, memory: { ...owed, makeup: 3 } }).memory).toEqual({ makeup: 0, makeupSince: null, mockDelayed: 0 });
  });
  it("make-up is capped and expires, so it never turns into a mountain", () => {
    expect(sizeCall({ ...base, health: "restDay", memory: { ...EMPTY_MEMORY, makeup: 55, makeupSince: "2026-11-09" } }).memory.makeup).toBe(MAKEUP_MAX);
    expect(sizeCall({ ...base, memory: { makeup: 40, makeupSince: "2026-10-20", mockDelayed: 0 } })).toMatchObject({ size: 25, memory: { makeup: 0, makeupSince: null } });
  });
  it("mock days: the size is the paper; the mock counter moves or resets", () => {
    expect(sizeCall({ ...base, kind: "mock", size: 180, memory: { ...EMPTY_MEMORY, mockDelayed: 2 } })).toMatchObject({ size: 180, memory: { mockDelayed: 0 } });
    const moved = sizeCall({ ...base, mockMoved: true, health: "restDay" });
    expect(moved.memory.mockDelayed).toBe(1);
    expect(moved.disagreed.map((d) => d.topic)).toEqual(["mock", "size"]);
  });
  it("over a week, rest days do not cost the goal its questions", () => {
    // 2 rest days then 5 good days: the week's total matches 7 × the goal size
    let memory = EMPTY_MEMORY;
    let total = 0;
    const health = ["restDay", "restDay", "none", "none", "none", "none", "none", "none", "none"] as const;
    for (let i = 0; i < health.length; i++) {
      const r = sizeCall({ ...base, today: `2026-11-${10 + i}`, health: health[i], memory, yesterdayDone: true });
      memory = r.memory;
      total += r.size;
    }
    expect(memory.makeup).toBe(0);
    expect(total).toBe(25 * health.length);
  });
});
