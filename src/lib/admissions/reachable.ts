/**
 * Which colleges a NEET rank reached in an MCC counselling round (pure: no I/O, unit-tested in reachable.test.ts).
 * A college is "reached" when the student's rank is at or above the round's closing rank for their category, course and
 * quota (the closing rank is the last candidate allotted that round). Reached in round 1 is not a guarantee: later
 * rounds, vacancies and choices change the list.
 */
export const CATEGORY_OPTIONS = ["General", "OBC", "SC", "ST", "EWS"] as const;
export type Category = (typeof CATEGORY_OPTIONS)[number];
export const COURSE_OPTIONS = ["MBBS", "BDS", "B.Sc. Nursing"] as const;
export type Course = (typeof COURSE_OPTIONS)[number];

export interface ClosingRow {
  institute: string;
  course: string;
  quota: string;
  category: string;
  closingRank: number;
  allotted: number;
}

export const MAX_RANK = 2_000_000;

export function parseRank(v: unknown): number | null {
  const n = Number(String(v ?? "").replace(/,/g, "").trim());
  return Number.isInteger(n) && n >= 1 && n <= MAX_RANK ? n : null;
}

/** Colleges reached, tightest first (lowest closing rank = the most sought-after seats the student still reaches). */
export function reachableColleges(rows: ClosingRow[], q: { rank: number; category: Category; course: Course }): ClosingRow[] {
  return rows
    .filter((r) => r.course === q.course && r.category === q.category && r.closingRank >= q.rank)
    .sort((a, b) => a.closingRank - b.closingRank || a.institute.localeCompare(b.institute));
}
