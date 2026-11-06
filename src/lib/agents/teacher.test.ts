import { describe, expect, it } from "vitest";
import { CHAPTER_PREREQS } from "@/config/prerequisites";
import { chapterStates, foundationsOf, learningPath, rootCause, stageOf } from "./teacher";
import { decideMission, type AgentState } from "./studyAgent";

describe("prerequisite map", () => {
  it("uses real chapter ids, never points to itself and has no cycles", () => {
    const id = /^(phy|che|bio)1[12]-(ch|x)\d{2}$/;
    for (const [ch, ps] of Object.entries(CHAPTER_PREREQS)) {
      expect(ch).toMatch(id);
      for (const p of ps) expect(p).toMatch(id);
      expect(foundationsOf(ch).has(ch)).toBe(false);
    }
  });
  it("stays inside one subject", () => {
    for (const [ch, ps] of Object.entries(CHAPTER_PREREQS)) for (const p of ps) expect(p.slice(0, 3)).toBe(ch.slice(0, 3));
  });
});

describe("teaching engine", () => {
  const st = (m: number, a: number) => ({ mastery: m, attempts: a });

  it("stages: learn → practice → prove → retain", () => {
    expect(stageOf(undefined)).toBe("learn");
    expect(stageOf(st(0.9, 2))).toBe("learn");
    expect(stageOf(st(0.4, 10))).toBe("practice");
    expect(stageOf(st(0, 3))).toBe("learn"); // 3 answers, none right: basics missing
    expect(stageOf(st(0.1, 12))).toBe("practice");
    expect(stageOf(st(0.7, 10))).toBe("prove");
    expect(stageOf(st(0.8, 5))).toBe("prove");
    expect(stageOf(st(0.8, 10))).toBe("retain");
  });

  it("chapter strength is weighted by answers", () => {
    const s = chapterStates([
      { chapterId: "c", mastery: 1, attempts: 3 },
      { chapterId: "c", mastery: 0, attempts: 1 },
      { chapterId: "d", mastery: 0.5, attempts: 0 },
    ]);
    expect(s.get("c")).toEqual({ mastery: 0.75, attempts: 4 });
    expect(s.has("d")).toBe(false);
  });

  it("traces a weak chapter to its deepest weak foundation", () => {
    // Laws of Motion ← Motion in a Plane ← Motion in a Straight Line ← Units
    const states = new Map([
      ["phy11-ch04", st(0.3, 10)],
      ["phy11-ch03", st(0.35, 6)],
      ["phy11-ch02", st(0.8, 9)],
    ]);
    expect(rootCause("phy11-ch04", states)).toEqual({ root: "phy11-ch03", path: ["phy11-ch03", "phy11-ch04"] });
    const lp = learningPath("phy11-ch04", states);
    expect(lp.root).toBe("phy11-ch03");
    expect(lp.steps.map((s) => s.stage)).toEqual(["practice", "practice"]);
  });

  it("no weak foundation, or untested foundations → no root cause", () => {
    expect(rootCause("phy11-ch04", new Map([["phy11-ch04", st(0.2, 10)]]))).toBeNull();
    expect(rootCause("phy11-ch04", new Map([["phy11-ch03", st(0.1, 2)]]))).toBeNull();
  });

  it("the Study Agent fixes the foundation first and says why", () => {
    const s: AgentState = {
      today: "2026-11-10",
      concepts: [
        { id: "lm", chapterId: "phy11-ch04", name: "Newton's laws", probability: 0.9 },
        { id: "vec", chapterId: "phy11-ch03", name: "Vectors", probability: 0.4 },
      ],
      mastery: new Map([
        ["lm", { mastery: 0.2, attempts: 10 }],
        ["vec", { mastery: 0.3, attempts: 6 }],
      ]),
      missions: [],
      lastMockDate: "2026-11-09",
      reviewCandidates: [],
      lastCoach: null,
    };
    const d = decideMission(s);
    expect(d.focus[0].conceptId).toBe("vec");
    expect(d.reasons.find((r) => r.key === "rsRoot")?.vars).toMatchObject({ root: "Vectors", target: "Newton's laws" });
  });
});

describe("the daily mission follows the full plan", () => {
  it("this block's weak chapter leads, and the mission says why", () => {
    const s: AgentState = {
      today: "2026-11-10",
      concepts: [
        { id: "a", chapterId: "bio11-ch02", name: "Kingdom Monera", probability: 0.9 },
        { id: "b", chapterId: "bio12-ch05", name: "DNA replication", probability: 0.6 },
      ],
      mastery: new Map([
        ["a", { mastery: 0.3, attempts: 6 }],
        ["b", { mastery: 0.3, attempts: 6 }],
      ]),
      missions: [],
      lastMockDate: "2026-11-09",
      reviewCandidates: [],
      lastCoach: null,
      plan: { learn: [], fix: ["bio12-ch05"] },
    };
    const d = decideMission(s);
    expect(d.focus[0].conceptId).toBe("b");
    expect(d.reasons.some((r) => r.key === "rsPlanFix")).toBe(true);
    expect(decideMission({ ...s, plan: undefined }).focus[0].conceptId).toBe("a");
  });
});
