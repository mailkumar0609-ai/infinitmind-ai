import { describe, expect, it } from "vitest";
import { OUTREACH as O } from "@/config/outreach";
import { decideNudge, localSchedule, mayReach, usualHour, type OutreachFacts } from "./outreach";

const base: OutreachFacts = {
  hour: 18,
  today: "2026-11-10",
  usualHour: 17,
  mission: { status: "ready", questions: 20, minutes: 20 },
  streak: 0,
  pendingChange: null,
  checkpoint: null,
  projected: 200,
  inactiveDays: 0,
  recent: [],
};

describe("usualHour", () => {
  it("median start hour; default with too few tests; kept inside sensible hours", () => {
    expect(usualHour([18, 19, 17, 21, 18])).toBe(18);
    expect(usualHour([9, 10])).toBe(O.defaultHour);
    expect(usualHour([2, 3, 4])).toBe(O.quietUntil);
    expect(usualHour([23, 23, 23])).toBe(O.lastMissionHour - O.missionAfterHours);
  });
});

describe("mayReach: never noise", () => {
  it("quiet hours", () => {
    expect(mayReach({ ...base, hour: 6 })).toBe(false);
    expect(mayReach({ ...base, hour: 22 })).toBe(false);
    expect(mayReach({ ...base, hour: 7 })).toBe(true);
  });
  it("at most 2 a day", () => {
    const two = [
      { kind: "mission" as const, day: base.today, opened: true },
      { kind: "coordinator" as const, day: base.today, opened: true },
    ];
    expect(mayReach({ ...base, recent: two })).toBe(false);
  });
  it("backs off after 3 ignored messages", () => {
    const ignored = ["2026-11-09", "2026-11-08", "2026-11-07"].map((day) => ({ kind: "mission" as const, day, opened: false }));
    expect(mayReach({ ...base, recent: ignored })).toBe(false);
    expect(mayReach({ ...base, today: "2026-11-11", recent: ignored })).toBe(true);
    expect(mayReach({ ...base, recent: [{ ...ignored[0], opened: true }, ...ignored.slice(1)] })).toBe(true);
  });
});

describe("decideNudge: the one message that helps now", () => {
  it("a waiting coordinator change comes first, once a day", () => {
    expect(decideNudge({ ...base, pendingChange: { hours: 2 } })).toMatchObject({ kind: "coordinator", url: "/today#coordinator" });
    expect(decideNudge({ ...base, pendingChange: { hours: 0 } })?.kind).toBe("mission");
    expect(decideNudge({ ...base, pendingChange: { hours: 5 }, recent: [{ kind: "coordinator", day: base.today, opened: false }] })?.kind).toBe("mission");
  });
  it("the mission an hour after the usual study time, not before, once a day", () => {
    expect(decideNudge({ ...base, hour: 17 })).toBeNull();
    expect(decideNudge(base)).toEqual({ kind: "mission", vars: { n: 20, m: 20 }, url: "/today#mission" });
    expect(decideNudge({ ...base, mission: { ...base.mission!, status: "done" } })).toBeNull();
    expect(decideNudge({ ...base, recent: [{ kind: "mission", day: base.today, opened: true }] })).toBeNull();
  });
  it("evening: protect a streak", () => {
    expect(decideNudge({ ...base, hour: 20, streak: 4, recent: [{ kind: "mission", day: base.today, opened: false }] })).toMatchObject({ kind: "streak", vars: { d: 4 } });
    expect(decideNudge({ ...base, hour: 20, streak: 1 })).toBeNull();
  });
  it("a checkpoint close by when behind", () => {
    const f = { ...base, mission: null, checkpoint: { date: "2026-11-13", score: 240 }, projected: 210 };
    expect(decideNudge(f)).toMatchObject({ kind: "checkpoint", vars: { s: 240, p: 210 }, url: "/plan/goal" });
    expect(decideNudge({ ...f, projected: 235 })).toBeNull();
    expect(decideNudge({ ...f, checkpoint: { date: "2026-11-30", score: 240 } })).toBeNull();
    expect(decideNudge({ ...f, recent: [{ kind: "checkpoint", day: "2026-11-09", opened: true }] })).toBeNull();
  });
  it("a gentle comeback, less often after two weeks away", () => {
    const f = { ...base, mission: null, inactiveDays: 4 };
    expect(decideNudge(f)).toMatchObject({ kind: "comeback", vars: { d: 4 } });
    expect(decideNudge({ ...f, recent: [{ kind: "comeback", day: "2026-11-08", opened: false }] })).toBeNull();
    expect(decideNudge({ ...f, inactiveDays: 20, recent: [{ kind: "comeback", day: "2026-11-05", opened: false }] })).toBeNull();
    expect(decideNudge({ ...f, inactiveDays: 20, recent: [{ kind: "comeback", day: "2026-11-02", opened: false }] })?.kind).toBe("comeback");
  });
});

describe("localSchedule: on-phone reminders for the Android app", () => {
  it("today's mission and streak ahead, plus tomorrow's", () => {
    expect(localSchedule({ ...base, hour: 9, streak: 3 })).toEqual([
      { day: "2026-11-10", hour: 18, kind: "mission", vars: { n: 20, m: 20 }, url: "/today#mission" },
      { day: "2026-11-10", hour: 20, kind: "streak", vars: { d: 3 }, url: "/today#mission" },
      { day: "2026-11-11", hour: 18, kind: "next", vars: {}, url: "/today#mission" },
    ]);
  });
  it("a done mission or a passed hour leaves only tomorrow", () => {
    expect(localSchedule({ ...base, hour: 9, mission: { ...base.mission!, status: "done" } }).map((r) => r.day)).toEqual(["2026-11-11"]);
    expect(localSchedule({ ...base, hour: 21, streak: 3 }).map((r) => r.kind)).toEqual(["next"]);
  });
});
