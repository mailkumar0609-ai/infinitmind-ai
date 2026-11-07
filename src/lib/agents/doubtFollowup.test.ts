import { describe, expect, it } from "vitest";
import { followupOutcome, followupPicks, isExpired, type DoubtRow } from "./doubtFollowup";

const d = (id: string, askedDay: string, candidates: string[], extra: Partial<DoubtRow> = {}): DoubtRow => ({ id, askedDay, status: "pending", candidates, tries: 0, dueOn: null, used: [], ...extra });

describe("doubt follow-up", () => {
  const today = "2026-11-08";
  it("from the next day, one new question per doubt, newest doubts first, at most 2 a day", () => {
    const picks = followupPicks(
      [d("old", "2026-11-05", ["a1", "a2"]), d("new", "2026-11-07", ["b1", "b2"]), d("mid", "2026-11-06", ["c1"]), d("todays", today, ["t1"])],
      { today, seen: new Set(["b1"]), inMission: new Set() },
    );
    expect(picks).toEqual([{ doubtId: "new", questionId: "b2" }, { doubtId: "mid", questionId: "c1" }]);
  });
  it("never a question already in the mission or already used for this doubt; expired after 7 days", () => {
    expect(followupPicks([d("x", "2026-11-07", ["q1", "q2"], { used: ["q2"] })], { today, seen: new Set(), inMission: new Set(["q1"]) })).toEqual([]);
    expect(isExpired({ askedDay: "2026-10-31" }, today)).toBe(true);
    expect(isExpired({ askedDay: "2026-11-01" }, today)).toBe(false);
    expect(followupPicks([d("x", "2026-10-30", ["q1"])], { today, seen: new Set(), inMission: new Set() })).toEqual([]);
  });
  it("a retry waits for its day", () => {
    const r = d("r", "2026-11-05", ["q1", "q2"], { status: "retry", dueOn: "2026-11-09", used: ["q1"], tries: 1 });
    expect(followupPicks([r], { today, seen: new Set(), inMission: new Set() })).toEqual([]);
    expect(followupPicks([r], { today: "2026-11-09", seen: new Set(), inMission: new Set() })).toEqual([{ doubtId: "r", questionId: "q2" }]);
  });
  it("right → passed; wrong → one more try 2 days later; wrong again → failed", () => {
    expect(followupOutcome(true, 0, today)).toEqual({ status: "passed" });
    expect(followupOutcome(false, 0, today)).toEqual({ status: "retry", dueOn: "2026-11-10" });
    expect(followupOutcome(false, 1, today)).toEqual({ status: "failed" });
  });
});
