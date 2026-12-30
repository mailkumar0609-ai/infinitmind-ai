/**
 * Which JoSAA seats a JEE rank can reach (pure: no I/O). Compares the student's rank with the final-round closing ranks
 * of the last two years. IITs (and IISc) take JEE Advanced ranks; NITs, IIITs and the other institutes JEE Main ranks.
 * OPEN seats use the common rank list (CRL), reserved seats the student's rank in that category's own list.
 */
export type InstituteKind = "IIT" | "NIT" | "IIIT" | "GFTI";
/** institute index, program index, quota, seat type, gender pool, closing rank newest year, closing rank the year before */
export type JosaaRow = [number, number, string, string, "N" | "F", number, number | null];
export interface JosaaData {
  years: { year: number; round: number }[];
  institutes: [string, InstituteKind, string | null][];
  programs: string[];
  rows: JosaaRow[];
}

export const JEE_CATEGORIES = ["OPEN", "EWS", "OBC-NCL", "SC", "ST"] as const;
export type JeeCategory = (typeof JEE_CATEGORIES)[number];

export const CHANCES = ["high", "good", "maybe", "low"] as const;
export type Chance = (typeof CHANCES)[number];
/**
 * How often each label was right when the 2024 and 2025 closing ranks were used for 2026 (scripts/extract/josaa_ranks.py
 * check; ordinary seats, ranks near the cut-off; the lower of JEE Main and JEE Advanced, rounded down to 5).
 */
export const CHANCE_HELD: Record<Chance, number> = { high: 95, good: 85, maybe: 55, low: 30 };

export function chanceOf(rank: number, newest: number, before: number | null): Chance | null {
  const lo = Math.min(newest, before ?? newest);
  const hi = Math.max(newest, before ?? newest);
  if (rank <= 0.85 * lo) return "high";
  if (rank <= lo) return "good";
  if (rank <= hi) return "maybe";
  return rank <= 1.1 * hi ? "low" : null;
}

/** PwD seats are few and their closing ranks jump more (87 / 69 / 50 / 35% held in the same check), so each label goes one step down. */
const CAUTIOUS: Record<Chance, Chance> = { high: "good", good: "maybe", maybe: "low", low: "low" };

/** Union territories without an NIT of their own → the NIT whose home-state seats they share (JoSAA business rules 2026). */
const UT_NIT: Record<string, string> = {
  "Andaman and Nicobar Islands": "National Institute of Technology Puducherry",
  "Dadra and Nagar Haveli and Daman and Diu": "National Institute of Technology Goa",
  Lakshadweep: "National Institute of Technology Goa",
  Chandigarh: "National Institute of Technology Delhi",
  Ladakh: "National Institute of Technology, Srinagar",
};
const QUOTA_STATE: Record<string, string> = { GO: "Goa", JK: "Jammu and Kashmir", LA: "Ladakh" };

export function statesOf(d: JosaaData): string[] {
  return [...new Set([...d.institutes.flatMap((i) => (i[2] ? [i[2]] : [])), ...Object.keys(UT_NIT)])].sort();
}

/** May a student from this state take a seat of this quota at this institute? */
export function quotaOpen(quota: string, institute: string, home: string | null, state: string): boolean {
  if (quota === "AI") return true;
  if (quota in QUOTA_STATE) return QUOTA_STATE[quota] === state;
  const own = home === state || UT_NIT[state] === institute;
  if (quota === "OS") return !own;
  // NIT Goa's "HS" rows are the share of the union territories; Goa itself has the "GO" rows
  if (institute === "National Institute of Technology Goa" && state === "Goa") return false;
  return own;
}

export interface JosaaQuery {
  exam: "main" | "advanced";
  /** Common rank list (CRL). */
  rank: number;
  category: JeeCategory;
  /** Rank in the category's list; null = not known, then only OPEN seats are compared. */
  categoryRank: number | null;
  /** Rank in the PwD list of the category; null = not a PwD candidate, or not known. */
  pwdRank: number | null;
  state: string;
  female: boolean;
  kind?: InstituteKind | null;
  branch?: string;
}

export interface Reach {
  institute: string;
  kind: InstituteKind;
  program: string;
  quota: string;
  seat: string;
  femaleSeat: boolean;
  closing: number;
  before: number | null;
  chance: Chance;
}

/** One line per institute and program (its best seat for this student), best chances first, most wanted seats first inside each. */
export function reachableSeats(d: JosaaData, q: JosaaQuery): Reach[] {
  const best = new Map<string, Reach & { room: number }>();
  const words = (q.branch ?? "").toLowerCase().split(/\s+/).filter(Boolean);
  for (const [i, p, quota, seat, pool, closing, before] of d.rows) {
    const [institute, kind, home] = d.institutes[i];
    if ((kind === "IIT") !== (q.exam === "advanced") || (q.kind && kind !== q.kind)) continue;
    if (pool === "F" && !q.female) continue;
    const rank = seat === "OPEN" ? q.rank : seat === `${q.category} (PwD)` ? q.pwdRank : seat === q.category ? q.categoryRank : null;
    if (rank === null || !quotaOpen(quota, institute, home, q.state)) continue;
    const program = d.programs[p];
    if (words.length && !words.every((w) => program.toLowerCase().includes(w))) continue;
    const plain = chanceOf(rank, closing, before);
    if (!plain) continue;
    const chance = seat.endsWith("(PwD)") ? CAUTIOUS[plain] : plain;
    const room = Math.min(closing, before ?? closing) / rank;
    const key = `${i}|${p}`;
    const prev = best.get(key);
    const better = !prev || CHANCES.indexOf(chance) < CHANCES.indexOf(prev.chance) || (chance === prev.chance && room > prev.room);
    if (better) best.set(key, { institute, kind, program, quota, seat, femaleSeat: pool === "F", closing, before, chance, room });
  }
  return [...best.values()]
    .sort((a, b) => CHANCES.indexOf(a.chance) - CHANCES.indexOf(b.chance) || a.room - b.room || a.institute.localeCompare(b.institute))
    .map(({ room, ...r }) => (void room, r));
}

/** Candidates who took JEE Main 2026 Paper 1 in at least one session (NTA press release, 20 April 2026). */
export const JEE_MAIN_CANDIDATES = { year: 2026, appeared: 1_538_468 };

/** NTA percentile → approximate CRL: the share of candidates above it. Real ranks also depend on ties and on next year's number. */
export function rankFromPercentile(p: number): number | null {
  if (!(p >= 0 && p <= 100)) return null;
  return Math.max(1, Math.ceil(((100 - p) / 100) * JEE_MAIN_CANDIDATES.appeared - 1e-6));
}
