import { describe, expect, it } from "vitest";
import { parseRank, reachableColleges, type ClosingRow } from "./reachable";

const rows: ClosingRow[] = [
  { institute: "A", course: "MBBS", quota: "Open Seat Quota", category: "General", closingRank: 5000, allotted: 40 },
  { institute: "B", course: "MBBS", quota: "Open Seat Quota", category: "General", closingRank: 20000, allotted: 30 },
  { institute: "C", course: "MBBS", quota: "Open Seat Quota", category: "OBC", closingRank: 30000, allotted: 30 },
  { institute: "D", course: "BDS", quota: "Open Seat Quota", category: "General", closingRank: 90000, allotted: 30 },
];

describe("reachableColleges", () => {
  it("keeps colleges whose closing rank is at or above the student's rank, same course and category, tightest first", () => {
    // Rank 4000 is better than both closing ranks (5000 and 20000): both reached, A first (tighter).
    expect(reachableColleges(rows, { rank: 4000, category: "General", course: "MBBS" }).map((r) => r.institute)).toEqual(["A", "B"]);
    // Rank 10000 misses A (closes at 5000) but reaches B (closes at 20000).
    expect(reachableColleges(rows, { rank: 10000, category: "General", course: "MBBS" }).map((r) => r.institute)).toEqual(["B"]);
  });

  it("counts a rank equal to the closing rank as reached", () => {
    expect(reachableColleges(rows, { rank: 5000, category: "General", course: "MBBS" }).map((r) => r.institute)).toEqual(["A", "B"]);
  });

  it("returns nothing for a rank worse than every closing rank in that category", () => {
    expect(reachableColleges(rows, { rank: 30000, category: "General", course: "MBBS" })).toEqual([]);
  });

  it("uses the category and course asked for", () => {
    expect(reachableColleges(rows, { rank: 25000, category: "OBC", course: "MBBS" }).map((r) => r.institute)).toEqual(["C"]);
    expect(reachableColleges(rows, { rank: 25000, category: "General", course: "BDS" }).map((r) => r.institute)).toEqual(["D"]);
  });
});

describe("parseRank", () => {
  it("accepts whole numbers with commas and rejects the rest", () => {
    expect(parseRank("12,345")).toBe(12345);
    expect(parseRank("0")).toBeNull();
    expect(parseRank("12.5")).toBeNull();
    expect(parseRank("")).toBeNull();
    expect(parseRank("9999999")).toBeNull();
  });
});

describe("reachableColleges for PwD candidates", () => {
  const pwdRows: ClosingRow[] = [
    { institute: "A", course: "MBBS", quota: "All India", category: "OBC", closingRank: 8000, allotted: 5 },
    { institute: "A", course: "MBBS", quota: "All India", category: "OBC PwD", closingRank: 40000, allotted: 1 },
    { institute: "B", course: "MBBS", quota: "All India", category: "OBC PwD", closingRank: 60000, allotted: 1 },
    { institute: "C", course: "MBBS", quota: "All India", category: "General PwD", closingRank: 90000, allotted: 1 },
  ];
  const names = (pwd: boolean, rank = 7000) => reachableColleges(pwdRows, { rank, category: "OBC", course: "MBBS", pwd }).map((r) => `${r.institute}:${r.closingRank}`);

  it("is unchanged without the PwD box", () => {
    expect(names(false)).toEqual(["A:8000"]);
  });
  it("adds PwD seats of the same category, one line per college and quota (the higher closing rank)", () => {
    expect(names(true)).toEqual(["A:40000", "B:60000"]);
  });
  it("never mixes in another category's PwD seats", () => {
    expect(names(true).some((n) => n.startsWith("C"))).toBe(false);
  });
});

