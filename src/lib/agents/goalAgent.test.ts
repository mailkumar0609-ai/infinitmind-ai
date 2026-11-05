import { describe, expect, it } from "vitest";
import { groupOfChapter, planToGoal, subjectWeights, PUSH_MISSION, NORMAL_MISSION, BEHIND_MOCK_DAYS, FINAL_MOCK_DAYS } from "./goalAgent";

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
