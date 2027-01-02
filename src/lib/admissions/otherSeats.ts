/**
 * Seats outside JoSAA's regular rounds: CSAB special rounds and the state counsellings that publish closing ranks (pure).
 * One year of closing ranks per source. All except Bihar compare the JEE Main common rank for every category; Bihar has
 * its own merit rank (UGEAC), with a separate rank for reserved seats.
 */
import { quotaOpen, rankListOf, type JeeCategory, type RankList } from "./josaa";

export type SourceId = "csab" | "delhi" | "mp" | "up" | "chandigarh" | "odisha" | "bihar" | "jharkhand" | "maharashtra";
export interface OtherSource {
  id: SourceId;
  state: string | null;
  year: number;
  round: string;
  url: string;
  ranks: "crl" | "own";
}
/** source, institute, program, quota, category, gender pool, closing rank (0 = every JEE Main rank was admitted) */
export type OtherRow = [number, number, number, string, string, "N" | "F", number];
export interface OtherData {
  sources: OtherSource[];
  institutes: [string, string | null][];
  programs: string[];
  rows: OtherRow[];
}

export const FITS = ["clear", "inside", "near"] as const;
export type Fit = (typeof FITS)[number];
/** Closing ranks of 2025 tested on 2026 (state_ranks.py check): the lowest of CSAB, Delhi, Madhya Pradesh, Chandigarh and Maharashtra, rounded down to 5. */
export const FIT_HELD: Record<Fit, number> = { clear: 85, inside: 50, near: 20 };
/** Only one year published: the labels could not be tested. */
export const UNTESTED: ReadonlySet<SourceId> = new Set(["odisha", "bihar", "up", "jharkhand"]);
export const fitOf = (rank: number, closing: number): Fit | null => (closing === 0 || rank <= 0.85 * closing ? "clear" : rank <= closing ? "inside" : rank <= 1.1 * closing ? "near" : null);

export const BIHAR_CATEGORIES = ["OPEN", "EWS", "BC", "EBC", "SC", "ST"] as const;
export type BiharCategory = (typeof BIHAR_CATEGORIES)[number];

/** Jharkhand's two lists of backward classes. */
const SPLIT = ["BC-I", "BC-II"];

export interface OtherQuery {
  exam: RankList;
  /** JEE Main common rank of that paper. */
  rank: number;
  category: JeeCategory;
  state: string;
  female: boolean;
  branch?: string;
  /** UGEAC merit rank, category and category rank, once Bihar has published them. */
  bihar?: { rank: number; category: BiharCategory; categoryRank: number | null } | null;
}
export interface OtherSeat {
  institute: string;
  program: string;
  quota: string;
  seat: string;
  femaleSeat: boolean;
  closing: number;
  fit: Fit;
}

/** One line per institute and program (its best seat for this student), most wanted first. */
export function otherSeats(d: OtherData, q: OtherQuery): { source: OtherSource; seats: OtherSeat[] }[] {
  if (q.exam === "advanced") return [];
  const words = (q.branch ?? "").toLowerCase().split(/\s+/).filter(Boolean);
  const best = d.sources.map(() => new Map<string, OtherSeat & { room: number }>());
  for (const [s, i, p, quota, seat, pool, closing] of d.rows) {
    const src = d.sources[s];
    const [institute, home] = d.institutes[i];
    const program = d.programs[p];
    if ((pool === "F" && !q.female) || rankListOf("GFTI", program) !== q.exam || !quotaOpen(quota, institute, home, q.state)) continue;
    let rank: number | null;
    if (src.ranks === "own") rank = !q.bihar ? null : seat === "OPEN" ? q.bihar.rank : seat === q.bihar.category ? q.bihar.categoryRank : null;
    else rank = seat === "OPEN" || seat === q.category || (q.category === "OBC-NCL" && SPLIT.includes(seat)) ? q.rank : null;
    if (rank === null || (words.length && !words.every((w) => program.toLowerCase().includes(w)))) continue;
    const fit = fitOf(rank, closing);
    if (!fit) continue;
    const room = closing === 0 ? Infinity : closing / rank;
    // BC-I and BC-II are different lists: each keeps its own line
    const key = `${i}|${p}|${SPLIT.includes(seat) ? seat : ""}`;
    const prev = best[s].get(key);
    if (!prev || room > prev.room) best[s].set(key, { institute, program, quota, seat, femaleSeat: pool === "F", closing, fit, room });
  }
  return d.sources
    .map((source, s) => ({
      source,
      seats: [...best[s].values()]
        .sort((a, b) => FITS.indexOf(a.fit) - FITS.indexOf(b.fit) || (a.room === b.room ? a.institute.localeCompare(b.institute) : a.room - b.room))
        .map(({ room, ...r }) => (void room, r)),
    }))
    .filter((x) => x.seats.length > 0)
    .sort((a, b) => Number(b.source.state === q.state) - Number(a.source.state === q.state));
}
