import { describe, expect, it } from "vitest";
import raw from "../../../data/processed/josaa_closing.json";
import { chanceOf, quotaOpen, rankListOf, reachableSeats, statesOf, type JosaaData, type JosaaQuery } from "./josaa";

const d = raw as unknown as JosaaData;
const GOA = "National Institute of Technology Goa";
const SRI = "National Institute of Technology, Srinagar";
const q: JosaaQuery = { exam: "main", rank: 20000, category: "OPEN", categoryRank: null, pwdRank: null, state: "Bihar", female: false };

describe("chanceOf", () => {
  it("compares with both years", () => {
    expect(chanceOf(800, 1000, 1200)).toBe("high");
    expect(chanceOf(1000, 1000, 1200)).toBe("good");
    expect(chanceOf(1100, 1000, 1200)).toBe("maybe");
    expect(chanceOf(1300, 1000, 1200)).toBe("low");
    expect(chanceOf(1400, 1000, 1200)).toBeNull();
    expect(chanceOf(1000, 1000, null)).toBe("good");
  });
});

describe("quotas", () => {
  it("gives home-state seats to the home state and other-state seats to everyone else", () => {
    expect(quotaOpen("HS", "NIT Patna", "Bihar", "Bihar")).toBe(true);
    expect(quotaOpen("OS", "NIT Patna", "Bihar", "Bihar")).toBe(false);
    expect(quotaOpen("OS", "NIT Patna", "Bihar", "Kerala")).toBe(true);
    expect(quotaOpen("HS", "NIT Patna", "Bihar", "Kerala")).toBe(false);
    expect(quotaOpen("AI", "IIIT Una", null, "Kerala")).toBe(true);
  });
  it("knows Goa, Srinagar and the union territories", () => {
    expect([quotaOpen("GO", GOA, "Goa", "Goa"), quotaOpen("HS", GOA, "Goa", "Goa"), quotaOpen("OS", GOA, "Goa", "Goa")]).toEqual([true, false, false]);
    expect([quotaOpen("GO", GOA, "Goa", "Lakshadweep"), quotaOpen("HS", GOA, "Goa", "Lakshadweep"), quotaOpen("OS", GOA, "Goa", "Lakshadweep")]).toEqual([false, true, false]);
    const jk = "Jammu and Kashmir";
    expect([quotaOpen("JK", SRI, jk, jk), quotaOpen("LA", SRI, jk, jk), quotaOpen("OS", SRI, jk, jk)]).toEqual([true, false, false]);
    expect([quotaOpen("JK", SRI, jk, "Ladakh"), quotaOpen("LA", SRI, jk, "Ladakh"), quotaOpen("OS", SRI, jk, "Ladakh")]).toEqual([false, true, false]);
    expect(quotaOpen("HS", "National Institute of Technology Delhi", "Delhi", "Chandigarh")).toBe(true);
  });
  it("lists every state and union territory", () => expect(statesOf(d)).toHaveLength(36));
});

describe("official data", () => {
  it("has the published closing ranks (IIT Bombay CSE 2026: 67)", () => {
    const top = (rank: number) => reachableSeats(d, { ...q, exam: "advanced", rank, branch: "computer science" }).find((r) => r.institute === "Indian Institute of Technology Bombay" && r.program.startsWith("Computer Science and Engineering (4"));
    expect(top(50)).toMatchObject({ closing: 67, before: 66, chance: "high", seat: "OPEN" });
    expect(top(200)).toBeUndefined();
  });
  it("keeps the two rank lists apart, shows each program once, and hides girls' seats from others", () => {
    const main = reachableSeats(d, q);
    expect(main.length).toBeGreaterThan(50);
    expect(main.some((r) => r.kind === "IIT" || r.femaleSeat)).toBe(false);
    expect(new Set(main.map((r) => `${r.institute}|${r.program}`)).size).toBe(main.length);
    expect(reachableSeats(d, { ...q, female: true }).some((r) => r.femaleSeat)).toBe(true);
    expect(reachableSeats(d, { ...q, exam: "advanced" }).every((r) => r.kind === "IIT")).toBe(true);
  });
  it("uses the category rank only for that category's seats", () => {
    expect(reachableSeats(d, { ...q, category: "SC" }).every((r) => r.seat === "OPEN")).toBe(true);
    const sc = reachableSeats(d, { ...q, rank: 300000, category: "SC", categoryRank: 3000 });
    expect(sc.length).toBeGreaterThan(20);
    expect(sc.every((r) => r.seat === "SC")).toBe(true);
    const pwd = reachableSeats(d, { ...q, rank: 900000, pwdRank: 100 });
    expect(pwd.length).toBeGreaterThan(20);
    expect(pwd.every((r) => r.seat === "OPEN (PwD)" && r.chance !== "high")).toBe(true);
  });
  it("compares B.Arch and B.Planning only with their own rank, one label lower", () => {
    const arch = reachableSeats(d, { ...q, exam: "arch", rank: 300 });
    expect(arch.length).toBeGreaterThan(10);
    expect(arch.every((r) => r.program.includes("Bachelor of Architecture") && r.kind !== "IIT" && r.chance !== "high")).toBe(true);
    const plan = reachableSeats(d, { ...q, exam: "plan", rank: 150 });
    expect(plan.map((r) => r.institute)).toContain("School of Planning & Architecture, New Delhi");
    expect(plan.every((r) => r.program.includes("Bachelor of Planning"))).toBe(true);
    expect(reachableSeats(d, q).some((r) => /Bachelor of (Architecture|Planning)/.test(r.program))).toBe(false);
    expect(reachableSeats(d, { ...q, exam: "advanced", rank: 15000, branch: "architecture (5" }).length).toBeGreaterThan(0);
    expect(rankListOf("IIT", "Architecture (5 Years, Bachelor of Architecture)")).toBe("advanced");
    expect(rankListOf("NIT", "Naval Architecture (4 Years, Bachelor of Technology)")).toBe("main");
  });
});
