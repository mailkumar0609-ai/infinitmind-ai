import { describe, expect, it } from "vitest";
import { missionReminderEmail, parentWeeklyEmail, signUnsubscribe, unsubscribeUrl, verifyUnsubscribe, weeklySummary } from "./notify";
import type { MarkingResult } from "./types";

const KEY = "test-secret";

const result = (correct: number, wrong: number, unattempted: number): MarkingResult =>
  ({
    total: { score: correct * 4 - wrong, maxScore: (correct + wrong + unattempted) * 4, correct, wrong, unattempted, bonus: 0, ungraded: 0, excluded: 0 },
  }) as MarkingResult;

describe("unsubscribe links", () => {
  it("verify only for the same kind and id", () => {
    const sig = signUnsubscribe("student", "u1", KEY);
    expect(verifyUnsubscribe("student", "u1", sig, KEY)).toBe(true);
    expect(verifyUnsubscribe("parent", "u1", sig, KEY)).toBe(false);
    expect(verifyUnsubscribe("student", "u2", sig, KEY)).toBe(false);
    expect(verifyUnsubscribe("student", "u1", "short", KEY)).toBe(false);
    const url = new URL(unsubscribeUrl("https://x.in", "parent", "c9", KEY));
    expect(url.pathname).toBe("/unsubscribe");
    expect(verifyUnsubscribe("parent", url.searchParams.get("id")!, url.searchParams.get("s")!, KEY)).toBe(true);
  });
});

describe("weeklySummary", () => {
  it("adds up the week and picks strongest / weakest real topics", () => {
    const s = weeklySummary(
      [result(10, 5, 5), result(15, 0, 5)],
      [{ status: "done" }, { status: "expired" }, { status: "done" }],
      [
        { name: "A", mastery: 0.9, attempts: 3 },
        { name: "B", mastery: 0.2, attempts: 2 },
        { name: "C", mastery: 0.6, attempts: 1 },
        { name: "D", mastery: 0.1, attempts: 0 }, // only guesses: no evidence, not shown
      ],
    );
    expect(s).toMatchObject({ missionsDone: 2, missionDays: 3, tests: 2, answered: 30, correct: 25 });
    expect(s.accuracy).toBeCloseTo(25 / 30);
    expect(s.scorePercent).toBeCloseTo((35 + 60) / 160);
    expect(s.strongest.map((x) => x.name)).toEqual(["A"]);
    expect(s.weakest.map((x) => x.name)).toEqual(["B", "C"]); // weakest first; D has no real evidence
  });
});

describe("emails", () => {
  const summary = weeklySummary([], [], []);
  it("write the parent report in the student's language, with an unsubscribe link", () => {
    const en = parentWeeklyEmail({ to: "p@x.in", lang: "en", studentName: "Asha", summary, unsubscribeUrl: "U", grievanceEmail: "g@x.in" });
    expect(en.subject).toBe("Asha's progress this week — InfiniteMind AI");
    expect(en.text).toContain("Stop the weekly email: U");
    expect(en.text).toContain("No tests this week");
    const hi = parentWeeklyEmail({ to: "p@x.in", lang: "hi", studentName: null, summary, unsubscribeUrl: "U", grievanceEmail: null });
    expect(hi.subject).toContain("प्रगति");
    expect(hi.text).not.toContain("undefined");
  });
  it("write the mission reminder", () => {
    const m = missionReminderEmail({
      to: "s@x.in",
      lang: "en",
      name: "Ravi",
      kind: "review",
      questions: 20,
      minutes: 20,
      focus: ["Photosynthesis"],
      reviewCount: 4,
      streak: 3,
      todayUrl: "https://x.in/today",
      unsubscribeUrl: "U",
    });
    expect(m.subject).toBe("Today's mission: Review day · 20 questions");
    expect(m.text).toContain("4 question(s) you got wrong earlier");
    expect(m.text).toContain("Streak: 3 day(s)");
    expect(m.text).not.toMatch(/will come|guaranteed/i);
  });
});
