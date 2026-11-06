import { describe, expect, it } from "vitest";
import { NEET_UG_PATTERN } from "@/config/neetPattern";
import { sourceName, yearMock, yearSources, type PaperInfo, type PaperQ } from "./yearMock";

const S = NEET_UG_PATTERN.sections;
const papers: PaperInfo[] = [
  { id: "2023_P", year: 2023, exam: "NEET", paper: "main" },
  { id: "2022_P", year: 2022, exam: "NEET", paper: "main" },
  { id: "2016_P", year: 2016, exam: "NEET", paper: "main" },
  { id: "2019_P", year: 2019, exam: "NEET", paper: "main" },
];
// a 200-question paper: blocks of 50 (physics 1–50, chemistry 51–100, botany 101–150, zoology 151–200)
const old = (paperId: string, liveFn: (n: number) => boolean = () => true): PaperQ[] =>
  Array.from({ length: 200 }, (_, i) => {
    const n = i + 1;
    const subject = (["physics", "chemistry", "botany", "zoology"] as const)[Math.floor(i / 50)];
    return { id: `${paperId}_q${n}`, paperId, qNo: n, subject, chapterId: `${subject.slice(0, 3)}_ch${n % 5}`, live: liveFn(n) };
  });
// a 180-question paper
const now = (paperId: string): PaperQ[] =>
  Array.from({ length: 180 }, (_, i) => {
    const subject = (["physics", "chemistry", "botany", "zoology"] as const)[Math.floor(i / 45)];
    return { id: `${paperId}_q${i + 1}`, paperId, qNo: i + 1, subject, chapterId: `${subject.slice(0, 3)}_ch${(i + 1) % 5}`, live: true };
  });

describe("yearMock: one real paper in today's pattern", () => {
  it("a 200-question paper keeps Section A + the first 10 of Section B per subject: exactly 45 / 45 / 90, printed order", () => {
    const m = yearMock("2022_NEET_main", old("2022_P"), papers, S)!;
    expect(m.ids).toHaveLength(180);
    expect(m.filled).toBe(0);
    expect(m.ids.slice(0, 3)).toEqual(["2022_P_q1", "2022_P_q2", "2022_P_q3"]);
    expect(m.ids).not.toContain("2022_P_q46"); // last 5 of physics Section B
    expect(m.ids).toContain("2022_P_q45");
    expect(m.ids.at(-1)).toBe("2022_P_q195");
  });
  it("a damaged question is replaced by one from the same chapter, nearest year first; fills are counted and named", () => {
    const all = [...old("2023_P", (n) => n !== 7), ...old("2022_P"), ...now("2016_P")];
    const m = yearMock("2023_NEET_main", all, papers, S)!;
    expect(m.ids).toHaveLength(180);
    expect(m.filled).toBe(1);
    expect(m.original).toBe(179);
    expect(m.fillYears).toEqual([2022]);
    const fill = m.ids[6];
    expect(fill.startsWith("2022_P")).toBe(true);
    expect(all.find((q) => q.id === fill)!.chapterId).toBe("phy_ch2"); // q7 → 7 % 5
  });
  it("questions the paper never had in the bank are filled from the same subject group", () => {
    const short = now("2019_P").filter((q) => !(q.subject === "physics" && q.qNo! > 40));
    const m = yearMock("2019_NEET_main", [...short, ...now("2016_P")], papers, S)!;
    expect(m.ids).toHaveLength(180);
    expect(m.filled).toBe(5);
    expect(m.ids.slice(40, 45).every((id) => id.startsWith("2016_P_q") && Number(id.split("q")[1]) <= 45)).toBe(true);
  });
  it("no question twice; unknown sitting → null", () => {
    const all = [...old("2023_P", (n) => n % 3 !== 0), ...old("2022_P"), ...now("2016_P")];
    const m = yearMock("2023_NEET_main", all, papers, S)!;
    expect(new Set(m.ids).size).toBe(m.ids.length);
    expect(yearMock("2001_NEET_main", all, papers, S)).toBeNull();
  });
});

describe("yearSources", () => {
  it("offers sittings from the given year with enough of their own questions, newest first", () => {
    const all = [...old("2023_P", (n) => n > 100), ...old("2022_P"), ...now("2016_P")];
    const s = yearSources(all, papers, S, 2016, 120);
    expect(s.map((x) => x.key)).toEqual(["2022_NEET_main", "2016_NEET_main"]); // 2023 has only 90 live
    expect(s[0]).toMatchObject({ original: 180, filled: 0 });
    expect(yearSources(all, papers, S, 2020, 120).map((x) => x.year)).toEqual([2022]);
  });
  it("names", () => {
    expect(sourceName({ exam: "NEET", year: 2026, paper: "reexam" })).toBe("NEET 2026 re-exam");
    expect(sourceName({ exam: "NEET", year: 2016, paper: "phase1" })).toBe("NEET 2016 phase 1");
    expect(sourceName({ exam: "AIPMT", year: 2015, paper: "main" })).toBe("AIPMT 2015");
  });
});
