import { describe, expect, it } from "vitest";
import { blueprint, buildPlan, correctFor, monthlyDates, splitTarget, stagePhases, type BlueprintInput, type PlanSources } from "./blueprint";
import { courseStart, planCourse } from "./course";

const parts: BlueprintInput["parts"] = [
  { group: "physics", score: 40, max: 180, questions: 45, accuracy: 0.4 },
  { group: "chemistry", score: 50, max: 180, questions: 45, accuracy: 0.45 },
  { group: "biology", score: 88, max: 360, questions: 90, accuracy: 0.5 },
];

describe("NEET marking", () => {
  it("right answers needed when everything is attempted (+4 / −1)", () => {
    expect(correctFor(700, 180)).toBe(176); // 4·176 − 4 = 700
    expect(correctFor(720, 180)).toBe(180);
    expect(correctFor(600, 180)).toBe(156); // 4·156 − 24 = 600
    expect(correctFor(-50, 45)).toBe(0);
  });
});

describe("splitTarget", () => {
  it("adds up to the target and gives more to the subject with more room", () => {
    const s = splitTarget(700, parts);
    expect(s.physics + s.chemistry + s.biology).toBe(700);
    expect(s.biology).toBeGreaterThan(s.physics);
    expect(s.physics).toBeLessThanOrEqual(180);
    expect(s.biology).toBeLessThanOrEqual(360);
  });
  it("a target below the prediction scales the parts down", () => {
    const s = splitTarget(89, parts);
    expect(s.physics + s.chemistry + s.biology).toBe(89);
  });
});

describe("blueprint", () => {
  const x: BlueprintInput = {
    target: 700,
    parts,
    chapters: [
      { chapterId: "bio11-ch08", name: "Cell", group: "biology", questions: 4, accuracy: 0.3, answered: 12 },
      { chapterId: "bio12-ch05", name: "Molecular Basis", group: "biology", questions: 6, accuracy: 0.7, answered: 10 },
      { chapterId: "bio12-ch10", name: "Microbes", group: "biology", questions: 2, accuracy: 0.99, answered: 9 },
      { chapterId: "phy11-ch02", name: "Motion in a Straight Line", group: "physics", questions: 2, accuracy: 0.5, answered: 1 },
      { chapterId: "che12-ch03", name: "Kinetics", group: "chemistry", questions: 3, accuracy: 0.4, answered: 8 },
    ],
    slots: [
      { chapterId: "che12-ch03", name: "Kinetics", group: "chemistry", kind: "learn", start: "2026-11-20", end: "2026-12-05" },
      { chapterId: "bio12-ch05", name: "Molecular Basis", group: "biology", kind: "learn", start: "2026-06-01", end: "2026-06-20" },
    ],
    checkpoints: [
      { date: "2026-12-06", score: 265 },
      { date: "2027-01-05", score: 350 },
      { date: "2027-03-15", score: 560 },
      { date: "2027-05-02", score: 700 },
    ],
    today: "2026-11-06",
    revisionStart: "2027-02-16",
    mockEveryDays: 5,
    revisionMockEveryDays: 2,
    questionsPerDay: 25,
  };
  const bp = blueprint(x);

  it("subject targets say what the exam needs", () => {
    const bio = bp.subjects.find((s) => s.group === "biology")!;
    expect(bio.correctNeeded).toBe(correctFor(bio.target, 90));
    expect(bio.accuracyNeeded).toBeCloseTo(bio.correctNeeded / 90);
  });
  it("chapter status and marks at stake, biggest first", () => {
    const st = Object.fromEntries(bp.chapters.map((c) => [c.chapterId, c.status]));
    expect(st).toEqual({ "bio11-ch08": "fix", "bio12-ch05": "build", "bio12-ch10": "strong", "phy11-ch02": "new", "che12-ch03": "fix" });
    expect(bp.chapters[0].marks).toBeGreaterThanOrEqual(bp.chapters[1].marks);
    expect(bp.chapters.find((c) => c.chapterId === "bio12-ch10")!.marks).toBe(0);
  });
  it("blocks run between checkpoints; revision blocks are numbered rounds; the last is the final stretch", () => {
    expect(bp.blocks.map((b) => [b.from, b.to, b.phase, b.round])).toEqual([
      ["2026-11-06", "2026-12-06", "learn", null],
      ["2026-12-06", "2027-01-05", "learn", null],
      ["2027-01-05", "2027-03-15", "learn", null],
      ["2027-03-15", "2027-05-02", "revision", 1],
    ]);
    expect(bp.blocks.at(-1)!.final).toBe(true);
    expect(bp.blocks[0].mocks).toBe(6);
    expect(bp.blocks[0].questions).toBe(30 * 25);
  });
  it("new chapters come from the course calendar; studied weak chapters are fixed early, most marks first", () => {
    expect(bp.blocks[0].learn.map((c) => c.chapterId)).toEqual(["che12-ch03"]);
    // Kinetics is still ahead in the course, so it is learnt there, not in the fix list
    expect(bp.blocks[0].fix.map((c) => c.chapterId)).toEqual(["bio12-ch05", "bio11-ch08"].sort((a, b) => (bp.chapters.findIndex((c) => c.chapterId === a) - bp.chapters.findIndex((c) => c.chapterId === b))));
    expect(bp.blocks.at(-1)!.learn).toEqual([]);
  });
});

describe("stagePhases", () => {
  const exam = "2027-05-02";
  it("Class 12: learn → boards → sprint → last days, cut at today", () => {
    const p = stagePhases("class12", "2026-11-06", exam, "2027-02-16");
    expect(p.map((x) => [x.key, x.from, x.to])).toEqual([
      ["c12_learn", "2026-11-06", "2027-02-15"],
      ["boards", "2027-02-15", "2027-04-04"],
      ["sprint", "2027-04-04", "2027-04-25"],
      ["last", "2027-04-25", exam],
    ]);
    expect(p.find((x) => x.key === "boards")!.mockEveryDays).toBeNull();
  });
  it("Class 11: Class 11 with school, then Class 12, boards, sprint", () => {
    const p = stagePhases("class11", "2026-11-06", "2028-05-07", "2028-02-07");
    expect(p.map((x) => x.key)).toEqual(["c11_school11", "c11_school12", "boards", "sprint", "last"]);
    expect(p[0].to).toBe("2027-03-31");
    expect(p[2]).toMatchObject({ from: "2028-02-15", to: "2028-04-04" });
  });
  it("Dropper: rebuild (at least 30 days) → full syllabus → revision → last days", () => {
    const p = stagePhases("dropper", "2026-11-06", exam, "2027-03-03");
    expect(p.map((x) => x.key)).toEqual(["d_rebuild", "d_cover", "d_revise", "last"]);
    expect(p[0].from).toBe("2026-11-06");
    expect(p[1].from).toBe(p[0].to);
    expect(p[2]).toMatchObject({ from: "2027-03-03", to: "2027-04-25" });
  });
  it("a phase already over is left out", () => {
    expect(stagePhases("class12", "2027-03-01", exam, "2027-02-16").map((x) => x.key)).toEqual(["boards", "sprint", "last"]);
  });
});

describe("plan without a target", () => {
  it("monthly blocks with no score, still filled from the course", () => {
    const dates = monthlyDates("2026-11-06", "2027-05-02");
    expect(dates.at(-1)).toEqual({ date: "2027-05-02", score: null });
    const bp = blueprint({
      target: null,
      parts: [],
      chapters: [],
      slots: [{ chapterId: "phy12-ch01", name: "Electric Charges", group: "physics", kind: "learn", start: "2026-11-10", end: "2026-11-25" }],
      checkpoints: dates,
      today: "2026-11-06",
      revisionStart: "2027-02-16",
      mockEveryDays: 14,
      revisionMockEveryDays: 4,
      questionsPerDay: 20,
    });
    expect(bp.subjects).toEqual([]);
    expect(bp.blocks[0]).toMatchObject({ score: null, learn: [{ chapterId: "phy12-ch01" }] });
  });
});

describe("each chapter in one block", () => {
  it("a chapter across a block boundary is listed only where it starts (or today, if under way)", () => {
    const bp = blueprint({
      target: null,
      parts: [],
      chapters: [],
      slots: [
        { chapterId: "phy11-ch03", name: "Motion in a Plane", group: "physics", kind: "learn", start: "2026-11-30", end: "2026-12-12" },
        { chapterId: "phy11-ch02", name: "Motion in a Straight Line", group: "physics", kind: "learn", start: "2026-10-28", end: "2026-11-10" },
      ],
      checkpoints: [{ date: "2026-12-06", score: null }, { date: "2027-01-05", score: null }],
      today: "2026-11-06",
      revisionStart: "2027-02-16",
      mockEveryDays: 14,
      revisionMockEveryDays: 4,
      questionsPerDay: 20,
    });
    expect(bp.blocks.map((b) => b.learn.map((c) => c.chapterId))).toEqual([["phy11-ch03", "phy11-ch02"], []]);
  });
});

describe("every student gets the same kind of plan", () => {
  const chapters = ["phy11-ch02", "phy12-ch01", "che11-ch02", "che12-ch03", "bio11-ch08", "bio12-ch05"].map((id, i) => ({
    id,
    name: id,
    group: (id.startsWith("phy") ? "physics" : id.startsWith("che") ? "chemistry" : "biology") as "physics" | "chemistry" | "biology",
    ncertClass: id.includes("11") ? 11 : 12,
    chapterNo: i + 1,
    weight: 1 + i,
  }));
  const prediction = {
    enoughData: true,
    parts: [
      { group: "physics" as const, prediction: { score: 40, maxScore: 180, accuracy: 0.4 } },
      { group: "chemistry" as const, prediction: { score: 50, maxScore: 180, accuracy: 0.45 } },
      { group: "biology" as const, prediction: { score: 88, maxScore: 360, accuracy: 0.5 } },
    ],
    chapters: [
      { chapterId: "bio11-ch08", questions: 4, accuracy: 0.3, answered: 12 },
      { chapterId: "phy11-ch02", questions: 2, accuracy: 0.35, answered: 8 },
    ],
  };
  const today = "2026-11-06";
  for (const stage of ["class11", "class12", "dropper"] as const) {
    const year = stage === "class11" ? 2028 : 2027;
    const course = planCourse({ stage, examYear: year, start: courseStart(stage, year, today), today, chapters });
    const goals: [string, PlanSources["goal"]][] = [
      ["with a target", { target: 600, projected: 178, mockEveryDays: 5, missionSize: 25, roadmap: { checkpoints: [{ date: course.examDate, score: 600, state: "exam" }], reviseFrom: null, names: {} } }],
      ["without a target", { target: null, projected: null, mockEveryDays: 7, missionSize: 20, roadmap: null }],
      ["with no goal data at all", null],
    ];
    for (const [label, goal] of goals) {
      for (const pred of [prediction, null]) {
        it(`${stage}, ${label}, ${pred ? "with" : "without"} answers`, () => {
          const r = buildPlan({ stage, today, exam: course.examDate, goal, prediction: pred, course, questionsOf: (g) => (g === "biology" ? 90 : 45) });
          expect(r.phases.length).toBeGreaterThan(1);
          expect(r.phases.at(-1)!.key).toBe("last");
          expect(r.bp.blocks.length).toBeGreaterThan(0);
          expect(r.bp.blocks.at(-1)!.to).toBe(course.examDate);
          // the mission always has the course's current chapters to follow while learning
          if (course.phase === "learn") expect(r.focusNow.learn.length).toBeGreaterThan(0);
          // a scored plan only with a target and enough answers
          expect(r.scored).toBe(!!(goal?.target && pred));
          if (pred && stage !== "class11") expect(r.focusNow.fix.length + r.focusNow.learn.length).toBeGreaterThan(0);
        });
      }
    }
  }
});
