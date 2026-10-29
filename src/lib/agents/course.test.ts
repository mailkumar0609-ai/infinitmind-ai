import { describe, expect, it } from "vitest";
import { examDate, examYearFor, parseStudyHours } from "@/config/tracks";
import { courseStart, orderChapters, planCourse, splitDays, type CourseChapter } from "./course";

const ch = (id: string, group: CourseChapter["group"], ncertClass: number, chapterNo: number, weight: number): CourseChapter => ({ id, name: id, group, ncertClass, chapterNo, weight });
const chapters = [
  ch("phy11-ch01", "physics", 11, 1, 10),
  ch("phy11-ch02", "physics", 11, 2, 40),
  ch("phy12-ch01", "physics", 12, 1, 30),
  ch("phy12-ch02", "physics", 12, 2, 5),
  ch("bio11-ch01", "biology", 11, 1, 20),
  ch("bio12-ch01", "biology", 12, 1, 20),
];

describe("track dates", () => {
  it("puts NEET on the first Sunday of May", () => {
    expect(examDate(2027).toISOString().slice(0, 10)).toBe("2027-05-02");
    expect(examDate(2026).toISOString().slice(0, 10)).toBe("2026-05-03");
  });
  it("picks the exam year from the stage when no target is set", () => {
    const oct = new Date("2026-10-29T00:00:00Z");
    expect(examYearFor("class12", null, oct)).toBe(2027);
    expect(examYearFor("class11", null, oct)).toBe(2028);
    expect(examYearFor("dropper", 2025, oct)).toBe(2027);
    expect(examYearFor("class11", 2029, oct)).toBe(2029);
  });
  it("starts school tracks in April and droppers when they join", () => {
    expect(courseStart("class12", 2027, "2026-10-01")).toBe("2026-04-01");
    expect(courseStart("dropper", 2027, "2026-10-01")).toBe("2026-10-01");
    expect(courseStart("dropper", 2027, "2026-05-20")).toBe("2026-06-15");
  });
});

describe("chapter order", () => {
  const ids = (s: Parameters<typeof orderChapters>[0]) => orderChapters(s, chapters.filter((c) => c.group === "physics")).map((o) => `${o.c.id}:${o.kind}`);
  it("follows each track", () => {
    expect(ids("class11")).toEqual(["phy11-ch01:learn", "phy11-ch02:learn", "phy12-ch01:learn", "phy12-ch02:learn"]);
    expect(ids("class12")).toEqual(["phy12-ch01:learn", "phy12-ch02:learn", "phy11-ch01:revise", "phy11-ch02:revise"]);
    expect(ids("dropper")).toEqual(["phy11-ch02:revise", "phy12-ch01:revise", "phy11-ch01:revise", "phy12-ch02:revise"]);
  });
});

describe("splitDays", () => {
  it("adds up exactly, follows weight and keeps the floor", () => {
    const d = splitDays([100, 1, 1, 50], 60, 2);
    expect(d.reduce((a, b) => a + b, 0)).toBe(60);
    expect(Math.min(...d)).toBeGreaterThanOrEqual(2);
    expect(d[0]).toBeGreaterThan(d[3]);
    expect(splitDays([1, 1, 1], 2, 2).reduce((a, b) => a + b, 0)).toBe(2);
    expect(splitDays([1, 2], 0, 2)).toEqual([0, 0]);
  });
});

describe("planCourse", () => {
  it("dropper: every group fits before revision, phase and mock dates are right", () => {
    const p = planCourse({ stage: "dropper", examYear: 2027, start: "2026-10-01", today: "2026-10-29", chapters });
    expect(p.examDate).toBe("2027-05-02");
    expect(p.revisionStart).toBe("2027-03-03");
    expect(p.phase).toBe("learn");
    for (const g of ["physics", "biology"]) {
      const mine = p.slots.filter((s) => s.group === g);
      expect(mine[0].start).toBe("2026-10-01");
      expect(mine.at(-1)!.end).toBe("2027-03-02");
    }
    expect(p.now.find((n) => n.group === "physics")!.current!.chapterId).toBe("phy11-ch02");
    expect(p.nextMock).toBe("2026-10-29"); // every 7 days from the start
    expect(p.daily).toEqual({ learnMinutes: 72, practiceMinutes: 288, questions: 144 });
    expect(p.compressed).toBe(false);
  });
  it("revision phase and after the exam", () => {
    const r = planCourse({ stage: "class12", examYear: 2027, start: "2026-04-01", today: "2027-03-01", chapters, dailyHours: 5 });
    expect(r.phase).toBe("revision");
    expect(r.now.every((n) => n.current === null)).toBe(true);
    expect(r.mockEveryDays).toBe(4);
    expect(r.daily.learnMinutes).toBe(60);
    const o = planCourse({ stage: "class12", examYear: 2027, start: "2026-04-01", today: "2027-05-10", chapters });
    expect(o.phase).toBe("over");
    expect(o.nextMock).toBeNull();
  });
  it("marks a window too short for the floor as compressed", () => {
    const p = planCourse({ stage: "dropper", examYear: 2027, start: "2027-03-01", today: "2027-03-01", chapters });
    expect(p.compressed).toBe(true);
    expect(p.slots.filter((s) => s.group === "physics").length).toBeLessThan(4); // the rest waits for revision
  });
});

describe("study hours field", () => {
  it("accepts the default or a listed hour only", () => {
    expect(parseStudyHours("")).toBeNull();
    expect(parseStudyHours("4")).toBe(4);
    for (const bad of ["0", "11", "2.5", "x"]) expect(parseStudyHours(bad)).toBeUndefined();
  });
});
