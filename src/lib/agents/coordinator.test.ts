import { describe, expect, it } from "vitest";
import { COORDINATOR as C } from "@/config/coordinator";
import { applyToDecision, applyToState, checkAdjustment, detectEvents, intentFromMessage, pausesMocks, rulesResponse, trialArm, type ActiveAdjustment, type Facts } from "./coordinator";

const base: Facts = {
  today: "2026-11-06",
  lastMock: null,
  previousMock: null,
  lineToday: 200,
  target: 700,
  projected: 190,
  reachable: 550,
  missedDays: 0,
  missedCheckpoint: null,
  wellbeing: "none",
  goalStatus: "stretch",
  recentEvents: [],
};

describe("detectEvents", () => {
  it("nothing happening → no event", () => {
    expect(detectEvents(base)).toEqual([]);
  });
  it("a fresh mock well below the plan line, or a big drop", () => {
    expect(detectEvents({ ...base, lastMock: { date: "2026-11-06", score: 160 } })[0].event).toBe("mock_below_plan");
    expect(detectEvents({ ...base, lineToday: null, lastMock: { date: "2026-11-05", score: 300 }, previousMock: 350 })[0].event).toBe("mock_below_plan");
    // an old mock is not an event any more
    expect(detectEvents({ ...base, lastMock: { date: "2026-11-01", score: 100 } })).toEqual([]);
  });
  it("a mock well above the plan line suggests aiming higher", () => {
    expect(detectEvents({ ...base, lastMock: { date: "2026-11-06", score: 260 } })[0]).toEqual({ event: "mock_above_plan", vars: { s: 260, line: 200 } });
  });
  it("missed days, a missed checkpoint, burnout while the goal pushes — most important first, no repeats", () => {
    const f = { ...base, missedDays: 3, wellbeing: "rest", missedCheckpoint: { date: "2026-11-05", score: 240, had: 190 } };
    expect(detectEvents(f).map((e) => e.event)).toEqual(["burnout_conflict", "missed_days", "checkpoint_missed"]);
    expect(detectEvents({ ...f, recentEvents: ["burnout_conflict", "missed_days"] }).map((e) => e.event)).toEqual(["checkpoint_missed"]);
    expect(detectEvents({ ...f, goalStatus: "on_track", missedDays: 1, missedCheckpoint: null })).toEqual([]);
  });
});

describe("checkAdjustment: the model can only act inside the limits", () => {
  const known = new Set(["bio12-ch05", "bio11-ch08", "phy11-ch04", "che11-ch04"]);
  const today = "2026-11-06";
  it("small changes start at once; big ones wait for the student", () => {
    expect(checkAdjustment({ kind: "light_days", days: 2, reason: "Rest reason here" }, today, known)).toMatchObject({ status: "active", startsOn: today, endsOn: "2026-11-07", params: { size: C.lightMissionSize } });
    expect(checkAdjustment({ kind: "focus_chapters", chapterIds: ["bio12-ch05"], days: 7, reason: "Mock reason here" }, today, known)).toMatchObject({ status: "active", endsOn: "2026-11-12" });
    expect(checkAdjustment({ kind: "pause", days: 6, why: "school_exams", reason: "Exams reason here" }, today, known, "2026-11-10")).toMatchObject({ status: "pending", startsOn: "2026-11-10", endsOn: "2026-11-15" });
    expect(checkAdjustment({ kind: "extra_mock", date: "2026-11-09", reason: "Practice reason here" }, today, known)).toMatchObject({ status: "pending", startsOn: "2026-11-09" });
    expect(checkAdjustment({ kind: "change_target", target: 550, reason: "Realistic reason here" }, today, known)).toMatchObject({ status: "pending", params: { target: 550 } });
  });
  it("refuses anything outside the limits, with a reason the model can read", () => {
    const bad = [
      checkAdjustment({ kind: "light_days", days: 10, reason: "x y" }, today, known),
      checkAdjustment({ kind: "pause", days: 30, reason: "x y" }, today, known),
      checkAdjustment({ kind: "focus_chapters", chapterIds: ["made-up"], reason: "x y" }, today, known),
      checkAdjustment({ kind: "focus_chapters", chapterIds: ["bio12-ch05", "bio11-ch08", "phy11-ch04", "che11-ch04"], reason: "x y" }, today, known),
      checkAdjustment({ kind: "extra_mock", date: "2026-12-30", reason: "x y" }, today, known),
      checkAdjustment({ kind: "extra_mock", date: today, reason: "x y" }, today, known),
      checkAdjustment({ kind: "change_target", target: 800, reason: "x y" }, today, known),
      checkAdjustment({ kind: "light_days", days: 1, reason: "" }, today, known),
      checkAdjustment({ kind: "pause", days: 3, why: "school_exams", reason: "school_exams" }, today, known),
    ];
    for (const b of bad) expect(b).toHaveProperty("error");
  });
  it("a start date in the past or far away falls back to today", () => {
    expect(checkAdjustment({ kind: "light_days", days: 1, reason: "Rest reason here" }, today, known, "2026-10-01")).toMatchObject({ startsOn: today });
    expect(checkAdjustment({ kind: "light_days", days: 1, reason: "Rest reason here" }, today, known, "2027-03-01")).toMatchObject({ startsOn: today });
  });
});

describe("rules (no model): same bounded changes", () => {
  it("each event gets a message and a change the limits allow", () => {
    const known = new Set(["bio12-ch05", "bio11-ch08", "phy11-ch04"]);
    for (const ev of ["mock_below_plan", "mock_above_plan", "missed_days", "checkpoint_missed", "burnout_conflict"] as const) {
      const r = rulesResponse({ event: ev, vars: {} }, ["bio12-ch05", "bio11-ch08", "phy11-ch04", "che11-ch04"], 550);
      expect(r.msgKey).toMatch(/^co/);
      for (const p of r.proposals) expect(checkAdjustment(p, "2026-11-06", known)).not.toHaveProperty("error");
    }
  });
});

describe("the mission job applies active changes", () => {
  const today = "2026-11-08";
  const d = { kind: "focus", totalQuestions: 25, reasons: [{ key: "rsWeak" }] };
  const adj = (kind: ActiveAdjustment["kind"], params: Record<string, unknown>, from = "2026-11-07", to = "2026-11-09"): ActiveAdjustment => ({ kind, params, startsOn: from, endsOn: to });

  it("focus chapters lead the mission", () => {
    const s = applyToState({ plan: { learn: ["phy11-ch02"], fix: ["bio11-ch08"] } }, [adj("focus_chapters", { chapterIds: ["bio12-ch05"] })], today);
    expect(s.plan.fix).toEqual(["bio12-ch05", "bio11-ch08"]);
    expect(applyToState({}, [adj("focus_chapters", { chapterIds: ["x"] }, "2026-11-10", "2026-11-12")], today)).toEqual({});
  });
  it("light days and pauses shorten; a pause blocks mocks; an extra mock day is a mock", () => {
    expect(applyToDecision(d, [adj("light_days", { size: 10 })], today, 180)).toMatchObject({ totalQuestions: 10, reasons: [{ key: "rsCoLight" }, { key: "rsWeak" }] });
    expect(applyToDecision(d, [adj("pause", { size: 10 })], today, 180)).toMatchObject({ totalQuestions: 10, reasons: [{ key: "rsCoPause", vars: { until: "2026-11-09" } }, { key: "rsWeak" }] });
    expect(pausesMocks([adj("pause", {})], today)).toBe(true);
    expect(pausesMocks([adj("pause", {}, "2026-11-01", "2026-11-02")], today)).toBe(false);
    expect(applyToDecision(d, [adj("extra_mock", { date: today }, today, today)], today, 180)).toMatchObject({ kind: "mock", totalQuestions: 180 });
    expect(applyToDecision(d, [], today, 180)).toBe(d);
  });
});

describe("trialArm: the fair comparison group", () => {
  it("about 20% of eligible events are held out, by a fixed hash", () => {
    let held = 0;
    for (let i = 0; i < 4000; i++) if (trialArm(`student-${i}`, "mock_below_plan", "2026-11-06") === "holdout") held++;
    expect(held / 4000).toBeGreaterThan(0.17);
    expect(held / 4000).toBeLessThan(0.23);
    expect(trialArm("student-7", "checkpoint_missed", "2026-11-06")).toBe(trialArm("student-7", "checkpoint_missed", "2026-11-06"));
  });
  it("a student's request, missed days and burnout are never held out; a stopped change is off", () => {
    for (const e of ["student_message", "missed_days", "burnout_conflict", "mock_above_plan"] as const) expect(trialArm("s", e, "2026-11-06")).toBe("always");
    expect(trialArm("s", "mock_below_plan", "2026-11-06", true)).toBe("off");
  });
});

describe("intentFromMessage: common messages are understood without the AI", () => {
  const k = (s: string) => intentFromMessage(s)?.proposals[0];
  it("illness → a 3-day pause the student accepts (English, Hinglish, Hindi)", () => {
    for (const s of ["today i am ill", "I have fever", "not well today", "mujhe bukhar hai", "मैं बीमार हूँ", "tabiyat kharab hai"]) expect(k(s), s).toMatchObject({ kind: "pause", days: 3, why: "illness" });
  });
  it("school exams → a 6-day pause; a NEET mock test is not a school exam", () => {
    for (const s of ["school exams from 10 to 15 Nov", "my pre-board exams start monday", "unit test next week", "कल से परीक्षा है"]) expect(k(s), s).toMatchObject({ kind: "pause", days: 6, why: "school_exams" });
    expect(intentFromMessage("the mock test was hard")).toBeNull();
  });
  it("away → 3-day pause; tired → 2 light days at once; anything else → null", () => {
    expect(k("going to a wedding this weekend")).toMatchObject({ kind: "pause", why: "other" });
    expect(k("feeling very tired and stressed")).toMatchObject({ kind: "light_days", days: 2 });
    expect(intentFromMessage("what is my rank?")).toBeNull();
  });
  it("every proposal passes the coordinator's own checks", () => {
    for (const s of ["ill", "school exams", "wedding", "tired"]) for (const p of intentFromMessage(s)!.proposals) expect("error" in checkAdjustment(p, "2026-11-07", new Set())).toBe(false);
  });
});
