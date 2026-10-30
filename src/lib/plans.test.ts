import { describe, expect, it } from "vitest";
import { daysLeft, effectivePlan, istDay, suggestPlan, summarizeUsage } from "./plans";

const now = new Date("2026-11-01T06:00:00Z");
const later = (days: number) => new Date(now.getTime() + days * 86_400_000).toISOString();

describe("effectivePlan", () => {
  it("uses a paid plan that has not ended", () => {
    expect(effectivePlan({ plan: "pro", plan_until: later(30), trial_ends_at: later(3) }, now)).toMatchObject({ plan: "pro", source: "paid" });
  });
  it("falls back to the trial, then Free", () => {
    expect(effectivePlan({ plan: "plus", plan_until: later(-1), trial_ends_at: later(2) }, now)).toMatchObject({ plan: "plus", source: "trial" });
    expect(effectivePlan({ plan: "plus", plan_until: later(-1), trial_ends_at: later(-1) }, now)).toMatchObject({ plan: "free", source: "free" });
    expect(effectivePlan(null, now)).toMatchObject({ plan: "free", source: "free", until: null });
  });
  it("ignores a paid date on the free plan", () => {
    expect(effectivePlan({ plan: "free", plan_until: later(30), trial_ends_at: null }, now).plan).toBe("free");
  });
});

describe("helpers", () => {
  it("counts days left, part days as one", () => {
    expect(daysLeft(new Date(later(0.2)), now)).toBe(1);
    expect(daysLeft(new Date(later(7)), now)).toBe(7);
    expect(daysLeft(new Date(later(-1)), now)).toBe(0);
  });
  it("uses the India date", () => {
    expect(istDay(new Date("2026-10-31T19:00:00Z"))).toBe("2026-11-01");
    expect(istDay(new Date("2026-10-31T19:00:00Z"), -6)).toBe("2026-10-26");
  });
  it("summarizes usage over active days", () => {
    const s = summarizeUsage(
      [
        { day: "2026-10-30", tutor: 4, explain: 2, agent: 0 },
        { day: "2026-10-31", tutor: 0, explain: 0, agent: 0 },
        { day: "2026-11-01", tutor: 6, explain: 4, agent: 1 },
      ],
      "2026-11-01",
    );
    expect(s.today).toEqual({ tutor: 6, explain: 4, agent: 1 });
    expect(s.activeDays).toBe(2);
    expect(s.avg.tutor).toBe(5);
  });
  it("suggests the cheapest plan that covers an average day", () => {
    expect(suggestPlan({ tutor: 1, explain: 2, agent: 0 })).toBe("free");
    expect(suggestPlan({ tutor: 4, explain: 3, agent: 1 })).toBe("plus");
    expect(suggestPlan({ tutor: 14, explain: 3, agent: 1 })).toBe("pro");
    expect(suggestPlan({ tutor: 40, explain: 3, agent: 1 })).toBe("pro");
  });
});
