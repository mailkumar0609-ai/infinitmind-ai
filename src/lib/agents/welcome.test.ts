import { describe, expect, it } from "vitest";
import { welcome, type Stage } from "./welcome";
import { t, tf } from "@/lib/i18n";

const base = { name: "Riya Sharma", stage: "class12" as const, target: 650, daysToExam: 178, examYear: 2027, tracking: true, predicted: false };

describe("welcome: personal, and the first step fits the student", () => {
  it("first name, days to the exam and the target", () => {
    const w = welcome(base);
    expect(tf("en", w.hello.key, w.hello.vars ?? {})).toContain("Riya");
    expect(tf("en", w.intro.key, w.intro.vars ?? {})).toMatch(/178[\s\S]*2027[\s\S]*650/);
    expect(w.cta).toBe("start_test");
  });
  it("no target: the plan is explained without a number and day 1 sets one", () => {
    const w = welcome({ ...base, target: null, name: null });
    expect(w.hello.key).toBe("wlHello");
    expect(w.firstDays[0].items[0].key).toBe("wlD1TargetTest");
  });
  it("under 18 without a parent's approval: day 1 is the approval, the button goes there", () => {
    const w = welcome({ ...base, tracking: false });
    expect(w.firstDays[0].items.map((i) => i.key)).toEqual(["wlD1Consent", "wlD1Read"]);
    expect(w.cta).toBe("consent");
  });
  it("already took the starting test → straight to Today", () => {
    expect(welcome({ ...base, predicted: true }).cta).toBe("today");
  });
  it("each year gets its own explanation; every message exists in English and Hindi", () => {
    const keys = new Set<string>();
    for (const stage of ["class11", "class12", "dropper", null] as Stage[])
      for (const tracking of [true, false])
        for (const target of [650, null]) {
          const w = welcome({ ...base, stage, tracking, target });
          for (const l of [w.hello, w.intro, w.stage, ...w.loop, ...w.team.map((x) => x.does), ...w.firstDays.flatMap((d) => d.items)]) keys.add(l.key);
          for (const k of [...w.team.map((x) => x.name), ...w.firstDays.map((d) => d.when), ...w.habits]) keys.add(k);
        }
    expect(new Set((["class11", "class12", "dropper", null] as Stage[]).map((s) => welcome({ ...base, stage: s }).stage.key)).size).toBe(4);
    for (const k of keys) {
      expect(t("en", k as never), k).not.toBe(k);
      expect(t("hi", k as never), k).not.toBe(t("en", k as never));
    }
  });
});
