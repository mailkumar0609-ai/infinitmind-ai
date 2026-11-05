import { describe, expect, it } from "vitest";
import { analyseMocks, ruleMessage } from "./mockAnalyst";
import { reviewWeek } from "./weeklyReview";
import { comebackDays, decideMission, type AgentState } from "./studyAgent";
import { planToGoal } from "./goalAgent";
import type { MarkingResult, QuestionResult } from "@/lib/types";

const q = (subject: QuestionResult["subject"], outcome: QuestionResult["outcome"], t: number, marks = outcome === "correct" ? 4 : outcome === "wrong" ? -1 : 0): QuestionResult => ({
  questionId: Math.random().toString(36).slice(2),
  subject,
  chapterId: null,
  outcome,
  marks,
  chosen: null,
  answer: "A" as QuestionResult["answer"],
  timeTakenSec: t,
  confidence: null,
});
const mock = (qs: QuestionResult[]) => ({ questions: qs }) as MarkingResult;

describe("mockAnalyst", () => {
  it("no mocks, no rules", () => expect(analyseMocks([])).toEqual([]));

  it("many wrong answers in Physics → skip when unsure; quick wrong guesses → slow down", () => {
    const qs = [
      ...Array.from({ length: 10 }, () => q("physics", "correct", 60)),
      ...Array.from({ length: 10 }, () => q("physics", "wrong", 10)),
      ...Array.from({ length: 30 }, () => q("botany", "correct", 30)),
    ];
    const rules = analyseMocks([mock(qs)]);
    const kinds = rules.map((r) => `${r.kind}:${"subject" in r ? r.subject : ""}`);
    expect(kinds).toContain("skip_unsure:physics");
    expect(kinds).toContain("slow_down_guesses:physics");
    expect(kinds.some((k) => k.endsWith("biology") && k.startsWith("skip"))).toBe(false);
    expect(ruleMessage(rules[0]).key).toMatch(/^mr_/);
  });

  it("time far above marks share → time sink; many blanks → finish the paper", () => {
    const qs = [
      ...Array.from({ length: 20 }, () => q("physics", "correct", 300)),
      ...Array.from({ length: 60 }, () => q("zoology", "correct", 30)),
      ...Array.from({ length: 15 }, () => q("chemistry", "unattempted", 0)),
    ];
    const rules = analyseMocks([mock(qs)]);
    expect(rules.find((r) => r.kind === "time_sink")).toMatchObject({ subject: "physics" });
    expect(rules.find((r) => r.kind === "finish_paper")).toMatchObject({ blank: 15 });
  });

  it("a balanced mock gives no rules", () => {
    const qs = [
      ...Array.from({ length: 30 }, () => q("physics", "correct", 60)),
      ...Array.from({ length: 30 }, () => q("chemistry", "correct", 60)),
      ...Array.from({ length: 60 }, () => q("botany", "correct", 60)),
    ];
    expect(analyseMocks([mock(qs)])).toEqual([]);
  });
});

describe("weeklyReview", () => {
  const week = { missionsDone: 6, questions: 120, correct: 84 };
  it("great week: score and accuracy up, top improved concepts", () => {
    const r = reviewWeek({
      thisWeek: week,
      lastWeek: { missionsDone: 4, questions: 80, correct: 48 },
      projectedNow: 520,
      projectedLastWeek: 500,
      changes: [
        { name: "Optics", before: 0.4, after: 0.6 },
        { name: "Cell", before: 0.5, after: 0.52 },
      ],
      focusNext: "physics",
    });
    expect(r.verdict).toBe("great");
    expect(r.scoreChange).toBe(20);
    expect(r.accuracyChange).toBe(10);
    expect(r.improved).toEqual([{ name: "Optics", gain: 20 }]);
    expect(r.lines.map((l) => l.key)).toEqual(["wr_great", "wrScoreUp", "wrAccUp", "wrImproved", "wrFocus_physics"]);
  });
  it("no missions → restart, no invented numbers", () => {
    const r = reviewWeek({ thisWeek: { missionsDone: 0, questions: 0, correct: 0 }, lastWeek: null, projectedNow: null, projectedLastWeek: null, changes: [], focusNext: null });
    expect(r.verdict).toBe("restart");
    expect(r.accuracy).toBeNull();
    expect(r.lines).toEqual([{ key: "wr_restart", vars: { d: 0 } }]);
  });
});

describe("comeback and exam phase in the Study Agent", () => {
  const base: AgentState = {
    today: "2026-11-10",
    concepts: [
      { id: "a", chapterId: "phy11-ch01", name: "Units", probability: 0.8 },
      { id: "b", chapterId: "phy11-ch02", name: "Motion", probability: 0.8 },
    ],
    mastery: new Map([
      ["a", { mastery: 0.5, attempts: 4 }],
      ["b", { mastery: 0.4, attempts: 0 }],
    ]),
    missions: [],
    lastMockDate: "2026-11-09",
    reviewCandidates: [],
    lastCoach: null,
  };
  const m = (date: string, status: "done" | "expired") => ({ date, kind: "focus" as const, status, focusIds: [] });

  it("counts missed days in a row before today", () => {
    expect(comebackDays([m("2026-11-09", "expired"), m("2026-11-08", "expired"), m("2026-11-07", "done")], "2026-11-10")).toBe(2);
    expect(comebackDays([m("2026-11-09", "done")], "2026-11-10")).toBe(0);
  });

  it("3+ missed days → a 10-question comeback mission", () => {
    const missions = [m("2026-11-09", "expired"), m("2026-11-08", "expired"), m("2026-11-07", "expired"), m("2026-11-06", "done")];
    const d = decideMission({ ...base, missions });
    expect(d.totalQuestions).toBe(10);
    expect(d.reasons.map((r) => r.key)).toContain("rsComeback");
  });

  it("revision phase focuses on concepts already studied and brings back more mistakes", () => {
    const goal = planToGoal({ target: 500, prediction: { low: 480, high: 540, max: 720 }, gains: [], daysToExam: 40, dailyHours: 4 });
    expect(goal.phase).toBe("revise");
    const reviewCandidates = Array.from({ length: 9 }, (_, i) => ({ questionId: `q${i}`, wrongOn: "2026-11-01" }));
    const d = decideMission({ ...base, goal, reviewCandidates });
    expect(d.focus.map((f) => f.conceptId)).toEqual(["a"]);
    expect(d.reviewIds.length).toBe(8);
  });
});
