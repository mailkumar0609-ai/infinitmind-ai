/**
 * State-quota seats of NEET UG counsellings that publish closing ranks (pure; data from scripts/extract/neet_state_ranks.py).
 * Ranks are NEET all-India ranks. Bihar splits OBC into BC and EBC, so an OBC student sees both, each with its own name.
 */
import { fitOf, FITS, type Fit } from "./otherSeats";
import type { Category, Course } from "./reachable";

export interface NeetStateSource { id: string; state: string; year: number; rounds: string; url: string }
export interface NeetStateData {
  sources: NeetStateSource[];
  /** name, and G (government), P (private) or "" when the official list does not say */
  institutes: [string, string][];
  /** source, institute, course, category, pool (F = girls only), closing rank */
  rows: [number, number, string, string, "N" | "F", number][];
}
export interface StateSeat { institute: string; kind: string; seat: string; girls: boolean; closing: number; fit: Fit }

const SEATS: Record<Category, string[]> = { General: ["OPEN"], EWS: ["OPEN", "EWS"], OBC: ["OPEN", "OBC-NCL", "BC", "EBC"], SC: ["OPEN", "SC"], ST: ["OPEN", "ST"] };

/** Bihar's 2025 closing ranks tested on 2026 (neet_state_ranks.py check): share of such ranks that got the seat again, rounded down to 5. */
export const STATE_FIT_HELD: Record<Fit, number> = { clear: 95, inside: 85, near: 65 };

/** Each college once per seat kind that is open to this student; the most wanted first inside each group. */
export function stateSeats(d: NeetStateData, q: { state: string; rank: number; category: Category; course: Course; girl: boolean }): { source: NeetStateSource; seats: StateSeat[] } | null {
  const s = d.sources.findIndex((x) => x.state === q.state);
  if (s < 0) return null;
  const best = new Map<string, StateSeat>();
  for (const [src, i, course, seat, pool, closing] of d.rows) {
    if (src !== s || course !== q.course || !SEATS[q.category].includes(seat) || (pool === "F" && !q.girl)) continue;
    const fit = fitOf(q.rank, closing);
    // BC and EBC are different lists, so a student of one must not be shown the other's seat as their own
    const key = `${i}|${seat === "BC" || seat === "EBC" ? seat : ""}`;
    const prev = best.get(key);
    if (fit && (!prev || closing > prev.closing)) best.set(key, { institute: d.institutes[i][0], kind: d.institutes[i][1], seat, girls: pool === "F", closing, fit });
  }
  return { source: d.sources[s], seats: [...best.values()].sort((a, b) => FITS.indexOf(a.fit) - FITS.indexOf(b.fit) || a.closing - b.closing) };
}
