import { describe, expect, it } from "vitest";
import { seededRng } from "./testBuilder";
import {
  addDays,
  decideMission,
  indiaDate,
  pickForConcepts,
  streak,
  weekStart,
  type AgentState,
  type ConceptPoolQuestion,
  type PastMission,
} from "./studyAgent";

const concepts = [
  { id: "photo", chapterId: "ch11", name: "Photosynthesis", probability: 0.9 },
  { id: "resp", chapterId: "ch12", name: "Respiration", probability: 0.8 },
  { id: "cell", chapterId: "ch08", name: "Cell organelles", probability: 0.6 },
  { id: "c4", chapterId: "ch11", name: "C4 pathway", probability: 0.85 },
];
const today = "2026-10-21";
const base = (over: Partial<AgentState> = {}): AgentState => ({
  today,
  concepts,
  mastery: new Map([["photo", { mastery: 0.4, attempts: 3 }]]),
  missions: [],
  lastMockDate: null,
  reviewCandidates: [],
  lastCoach: null,
  ...over,
});
const mission = (date: string, status: PastMission["status"], focusIds: string[] = [], kind: PastMission["kind"] = "focus"): PastMission => ({
  date,
  status,
  kind,
  focusIds,
});

describe("dates", () => {
  it("uses the India calendar day", () => {
    expect(indiaDate(new Date("2026-10-20T19:00:00Z"))).toBe("2026-10-21"); // 00:30 IST
    expect(indiaDate(new Date("2026-10-20T18:00:00Z"))).toBe("2026-10-20"); // 23:30 IST
    expect(addDays("2026-03-01", -1)).toBe("2026-02-28");
    expect(weekStart(new Date("2026-10-21T06:00:00Z"))).toBe("2026-10-19"); // Wednesday → Monday
    expect(weekStart(new Date("2026-10-25T18:00:00Z"))).toBe("2026-10-19"); // Sunday 23:30 IST
    expect(weekStart(new Date("2026-10-25T18:31:00Z"))).toBe("2026-10-26"); // Monday 00:01 IST
  });
  it("counts the streak of completed missions", () => {
    const ms = [mission("2026-10-20", "done"), mission("2026-10-19", "done"), mission("2026-10-17", "done")];
    expect(streak(ms, today)).toBe(2);
    expect(streak([...ms, mission(today, "done")], today)).toBe(3);
    expect(streak([mission("2026-10-18", "done")], today)).toBe(0);
  });
});

describe("decideMission", () => {
  it("starts a new student with a warm-up on high-probability concepts from different chapters", () => {
    const d = decideMission(base({ mastery: new Map() }));
    expect(d.kind).toBe("warmup");
    expect(d.focus.map((f) => f.conceptId)).toEqual(["photo", "resp", "cell"]);
    expect(d.totalQuestions).toBe(15);
  });

  it("focuses on forecast × weakness and brings back old mistakes", () => {
    const d = decideMission(
      base({
        reviewCandidates: [
          { questionId: "q9", wrongOn: "2026-10-19" },
          { questionId: "q8", wrongOn: today }, // wrong today: not due yet
        ],
      }),
    );
    expect(d.kind).toBe("focus");
    expect(d.focus.map((f) => f.conceptId)).toEqual(["c4", "resp"]); // 0.85×0.7 and 0.8×0.7 beat photo 0.9×0.6
    expect(d.reviewIds).toEqual(["q9"]);
    expect(d.totalQuestions).toBe(20);
    expect(d.reasons.map((r) => r.key)).toEqual(["rsWeak", "rsHighProb", "rsWeak", "rsHighProb", "rsReview"]);
  });

  it("rests a concept focused in the last 2 days unless it is very weak", () => {
    const d = decideMission(base({ missions: [mission("2026-10-20", "done", ["c4"])] }));
    expect(d.focus.map((f) => f.conceptId)).not.toContain("c4");
    const weak = decideMission(
      base({ mastery: new Map([["c4", { mastery: 0.1, attempts: 4 }]]), missions: [mission("2026-10-20", "done", ["c4"])] }),
    );
    expect(weak.focus[0].conceptId).toBe("c4");
  });

  it("makes it a review day with 3+ old mistakes, at most 5", () => {
    const reviewCandidates = Array.from({ length: 8 }, (_, i) => ({ questionId: `q${i}`, wrongOn: "2026-10-1" + i }));
    const d = decideMission(base({ reviewCandidates }));
    expect(d.kind).toBe("review");
    expect(d.reviewIds).toEqual(["q0", "q1", "q2", "q3", "q4"]); // oldest first
  });

  it("schedules a mock after 6 missions, then weekly; a short day after a missed one", () => {
    const six = Array.from({ length: 6 }, (_, i) => mission(addDays(today, -(i + 1)), "done"));
    expect(decideMission(base({ missions: six })).kind).toBe("mock");
    expect(decideMission(base({ missions: six, lastMockDate: "2026-10-18" })).kind).not.toBe("mock");
    expect(decideMission(base({ missions: six, lastMockDate: "2026-10-14" })).kind).toBe("mock");
    const missed = decideMission(base({ missions: [mission("2026-10-20", "ready")], lastMockDate: "2026-10-01" }));
    expect(missed.kind).toBe("focus");
    expect(missed.totalQuestions).toBe(15);
    expect(missed.reasons[0].key).toBe("rsWelcomeBack");
  });

  it("adds strategy tips from the last Coach report", () => {
    const d = decideMission(base({ lastCoach: [{ type: "guessing-loss", count: 4, marksLost: 20 }] }));
    expect(d.reasons.map((r) => r.key)).toContain("rsGuessTip");
  });
});

describe("pickForConcepts", () => {
  const pool: ConceptPoolQuestion[] = [
    ...Array.from({ length: 12 }, (_, i) => ({ id: `a${i}`, conceptId: "A", chapterId: "x", seen: i < 2 })),
    ...Array.from({ length: 3 }, (_, i) => ({ id: `b${i}`, conceptId: "B", chapterId: "y", seen: false })),
    ...Array.from({ length: 10 }, (_, i) => ({ id: `y${i}`, conceptId: "Y", chapterId: "y", seen: false })),
  ];
  const focus = [
    { conceptId: "A", chapterId: "x", name: "A", mastery: 0.3, probability: 0.9 },
    { conceptId: "B", chapterId: "y", name: "B", mastery: 0.3, probability: 0.9 },
  ];
  it("shares evenly, prefers fresh questions, fills a short concept from its chapter, skips excluded", () => {
    const ids = pickForConcepts(pool, focus, 16, new Set(["a5"]), seededRng(4));
    expect(ids).toHaveLength(16);
    expect(new Set(ids).size).toBe(16);
    expect(ids.filter((id) => id.startsWith("a"))).toHaveLength(8);
    expect(ids).not.toContain("a5");
    expect(ids.filter((id) => id === "a0" || id === "a1")).toHaveLength(0); // 9 fresh A questions remain
    expect(ids.filter((id) => id.startsWith("b"))).toHaveLength(3);
    expect(ids.filter((id) => id.startsWith("y"))).toHaveLength(5);
  });

  it("puts questions on NCERT lines that need work first", () => {
    const p2: ConceptPoolQuestion[] = Array.from({ length: 10 }, (_, i) => ({
      id: `q${i}`,
      conceptId: "A",
      chapterId: "x",
      seen: false,
      priority: i === 7 || i === 3 ? 3 : 0,
    }));
    const ids = pickForConcepts(p2, [focus[0]], 2, new Set(), seededRng(9));
    expect(ids.sort()).toEqual(["q3", "q7"]);
  });
});
