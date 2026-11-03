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

/**
 * Colleges reached, tightest first (lowest closing rank = the most sought-after seats the student still reaches).
 * A student with a disability (pwd) can be allotted a seat in their category's PwD quota or in the ordinary category
 * seats, so both are looked at; for one college and quota the seat with the higher closing rank is the one shown.
 */
export function reachableColleges(rows: ClosingRow[], q: { rank: number; category: Category; course: Course; pwd?: boolean }): ClosingRow[] {
  const allowed = new Set<string>([q.category, ...(q.pwd ? [`${q.category} PwD`] : [])]);
  const best = new Map<string, ClosingRow>();
  for (const r of rows) {
    if (r.course !== q.course || !allowed.has(r.category) || r.closingRank < q.rank) continue;
    const key = `${r.institute}|${r.quota}`;
    const prev = best.get(key);
    if (!prev || r.closingRank > prev.closingRank) best.set(key, r);
  }
  return [...best.values()].sort((a, b) => a.closingRank - b.closingRank || a.institute.localeCompare(b.institute));
}
