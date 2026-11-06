import { describe, expect, it } from "vitest";
import { groupOfChapter, planToGoal, roadmap, suggestTarget, subjectWeights, PUSH_MISSION, NORMAL_MISSION, BEHIND_MOCK_DAYS, FINAL_MOCK_DAYS } from "./goalAgent";

const pred = { low: 480, high: 540, max: 720 };
const base = { gains: [], daysToExam: 175, dailyHours: 4 };

describe("goalAgent", () => {
  it("maps chapter ids to subject groups", () => {
    expect(groupOfChapter("phy11-ch05")).toBe("physics");
    expect(groupOfChapter("che12-x17")).toBe("chemistry");
    expect(groupOfChapter("bio12-ch10")).toBe("biology");
    expect(groupOfChapter("xyz")).toBeNull();
  });

  it("weights subjects by marks lost, mean 1 when even, clamped", () => {
    expect(subjectWeights([])).toEqual({ physics: 1, chemistry: 1, biology: 1 });
    const w = subjectWeights([
      { chapterId: "phy11-ch05", marks: 30 },
      { chapterId: "che11-ch01", marks: 10 },
      { chapterId: "bio12-ch01", marks: 20 },
    ]);
    expect(w.physics).toBe(1.5);
    expect(w.chemistry).toBe(0.5);
    expect(w.biology).toBe(1);
    expect(subjectWeights([{ chapterId: "phy11-ch05", marks: 50 }]).physics).toBe(2);
  });

  it("no goal and no data never invent a projection", () => {
    expect(planToGoal({ ...base, target: null, prediction: pred }).status).toBe("no_goal");
    const p = planToGoal({ ...base, target: 600, prediction: null });
    expect(p.status).toBe("no_data");
    expect(p.projected).toBeNull();
  });

  it("ahead and on track keep the normal pace", () => {
    const a = planToGoal({ ...base, target: 500, prediction: pred });
    expect(a.status).toBe("ahead");
    expect(a.missionSize).toBe(NORMAL_MISSION);
    const o = planToGoal({ ...base, target: 530, prediction: pred });
    expect(o.status).toBe("on_track");
    expect(o.gap).toBe(20);
  });

  it("behind pushes mission size and mocks; stretch also shows a reachable target", () => {
    const b = planToGoal({ ...base, target: 650, prediction: pred }); // gap 140 over 25 weeks = 6/week
    expect(b.status).toBe("behind");
    expect(b.perWeek).toBe(6);
    expect(b.missionSize).toBe(PUSH_MISSION);
    expect(b.mockEveryDays).toBe(BEHIND_MOCK_DAYS);
    const s = planToGoal({ ...base, daysToExam: 70, target: 700, prediction: pred }); // gap 190 over 10 weeks
    expect(s.status).toBe("stretch");
    expect(s.reachable).toBe(660);
  });

  it("a student with little time per day is not pushed to bigger missions", () => {
    expect(planToGoal({ ...base, dailyHours: 1, target: 650, prediction: pred }).missionSize).toBe(NORMAL_MISSION);
  });

  it("final 60 days: a mock every 4 days", () => {
    expect(planToGoal({ ...base, daysToExam: 40, target: 500, prediction: pred }).mockEveryDays).toBe(FINAL_MOCK_DAYS);
  });
});

import { decideMission, type AgentState } from "./studyAgent";

describe("Study Agent follows the Goal Agent", () => {
  const concepts = [
    { id: "p1", chapterId: "phy11-ch05", name: "Friction", probability: 0.8 },
    { id: "b1", chapterId: "bio12-ch05", name: "Inheritance", probability: 0.8 },
  ];
  const state: AgentState = {
    today: "2026-11-10",
    concepts,
    mastery: new Map([
      ["p1", { mastery: 0.5, attempts: 5 }],
      ["b1", { mastery: 0.45, attempts: 5 }],
    ]),
    missions: [],
    lastMockDate: "2026-11-05",
    reviewCandidates: [],
    lastCoach: null,
  };
  it("without a goal the weaker concept leads; with physics weighted, physics leads and the mission grows", () => {
    expect(decideMission(state).focus[0].conceptId).toBe("b1");
    const plan = planToGoal({ target: 650, prediction: pred, gains: [{ chapterId: "phy11-ch05", marks: 40 }, { chapterId: "bio12-ch05", marks: 10 }], daysToExam: 175, dailyHours: 4 });
    const d = decideMission({ ...state, lastMockDate: "2026-11-08", goal: plan }); // mock not due yet
    expect(d.focus[0].conceptId).toBe("p1");
    expect(d.totalQuestions).toBe(PUSH_MISSION);
    expect(d.reasons.map((r) => r.key)).toContain("gsBehind");
  });
  it("a behind student gets the mock after 5 days instead of 7", () => {
    const plan = planToGoal({ target: 650, prediction: pred, gains: [], daysToExam: 175, dailyHours: 4 });
    expect(decideMission(state).kind).not.toBe("mock");
    expect(decideMission({ ...state, goal: plan }).kind).toBe("mock");
  });
});

describe("roadmap", () => {
  const today = new Date("2026-11-06T06:00:00Z");
  const exam = new Date("2027-05-02T06:00:00Z");
  const plan = planToGoal({ target: 700, prediction: { low: 135, high: 220, max: 720 }, gains: [], daysToExam: 177, dailyHours: null });
  const gains = [
    { chapterId: "bio12-ch05", marks: 30.4 },
    { chapterId: "phy11-ch02", marks: 12 },
    { chapterId: "bio11-ch08", marks: 22 },
    { chapterId: "che11-ch04", marks: 0.4 },
  ];
  it("dated checkpoints rise from the prediction to the target, ending on the exam day", () => {
    const r = roadmap(plan, gains, today, exam)!;
    const s = r.checkpoints.map((c) => c.score);
    expect(r.checkpoints.at(-1)).toMatchObject({ date: "2027-05-02", score: 700, state: "exam" });
    expect(s[0]).toBeGreaterThan(178);
    for (let i = 1; i < s.length; i++) expect(s[i]).toBeGreaterThanOrEqual(s[i - 1]);
    expect(r.checkpoints.length).toBeLessThanOrEqual(7);
  });
  it("lists where the marks are, biggest first, and when revision starts", () => {
    const r = roadmap(plan, gains, today, exam)!;
    expect(r.bySubject).toEqual([
      { subject: "biology", marks: 52 },
      { subject: "physics", marks: 12 },
      { subject: "chemistry", marks: 0 },
    ].filter((x) => x.marks > 0));
    expect(r.topChapters.map((c) => c.chapterId)).toEqual(["bio12-ch05", "bio11-ch08", "phy11-ch02"]);
    expect(r.reviseFrom).toBe("2027-03-03");
  });
  it("passed checkpoints are judged on the start line; the ones ahead are re-drawn from today", () => {
    // plan started 70 days ago at 150 with target 700; old target 500 before that is a different plan
    const h = [
      { date: "2026-08-20", projected: 120, target: 500 },
      { date: "2026-08-28", projected: 150, target: 700 },
      { date: "2026-09-25", projected: 200, target: 700 },
      { date: "2026-10-23", projected: 230, target: 700 },
      { date: "2026-11-05", projected: 170, target: 700 },
    ];
    const r = roadmap(plan, gains, today, exam, h)!;
    expect(r.start).toEqual({ date: "2026-08-28", score: 150 });
    const passed = r.checkpoints.filter((c) => c.state === "met" || c.state === "missed");
    // first checkpoint 8 Oct (every 41 days): line 150 + 550·41/247 ≈ 241, the student had 200 → missed
    expect(passed).toEqual([{ date: "2026-10-08", score: 241, had: 200, state: "missed" }]);
    const met = roadmap(plan, gains, today, exam, h.map((x) => (x.date === "2026-09-25" ? { ...x, projected: 260 } : x)))!;
    expect(met.checkpoints[0]).toMatchObject({ state: "met", had: 260 });
    expect(r.checkpoints.filter((c) => c.state === "next")).toHaveLength(1);
    expect(r.checkpoints.at(-1)!.state).toBe("exam");
    expect(r.vsLine).toBeLessThan(0);
    expect(r.change).toEqual({ from: 170, date: "2026-11-05", delta: 8 });
    // the next checkpoint is on the line from today's 178 to 700, not on the old line
    const next = r.checkpoints.find((c) => c.state === "next")!;
    const d = (Date.parse(next.date) - Date.parse("2026-11-06")) / 86_400_000;
    expect(next.score).toBe(Math.round(178 + ((700 - 178) * d) / 177));
  });
  it("a new target starts a new plan from today", () => {
    const r = roadmap(plan, gains, today, exam, [{ date: "2026-11-01", projected: 160, target: 600 }])!;
    expect(r.start).toEqual({ date: "2026-11-06", score: 178 });
    expect(r.checkpoints.some((c) => c.state === "met" || c.state === "missed")).toBe(false);
    expect(r.vsLine).toBe(0);
  });
  it("no goal or no prediction → no roadmap", () => {
    expect(roadmap({ ...plan, target: null }, gains, today, exam)).toBeNull();
    expect(roadmap({ ...plan, projected: null }, gains, today, exam)).toBeNull();
  });
});

describe("suggestTarget", () => {
  it("what is reachable at the realistic pace, rounded down to 10", () => {
    // projected 178, 25 weeks × 15 = +375 → 553 → 550
    expect(suggestTarget({ low: 135, high: 220, max: 720 }, 177)).toBe(550);
    expect(suggestTarget({ low: 600, high: 700, max: 720 }, 177)).toBe(720);
    expect(suggestTarget(null, 100)).toBeNull();
  });
});
