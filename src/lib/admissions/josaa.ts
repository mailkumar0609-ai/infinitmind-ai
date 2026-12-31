/**
 * Which JoSAA seats a JEE rank can reach (pure: no I/O). Compares the student's rank with the final-round closing ranks
 * of the last two years. IITs (and IISc) take JEE Advanced ranks; NITs, IIITs and the other institutes JEE Main ranks:
 * Paper 1 for B.Tech, B.Sc and B.Des, Paper 2A for B.Arch and Paper 2B for B.Planning.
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

/** The rank a seat is given on. */
export const RANK_LISTS = ["main", "advanced", "arch", "plan"] as const;
export type RankList = (typeof RANK_LISTS)[number];
export function rankListOf(kind: InstituteKind, program: string): RankList {
  if (kind === "IIT") return "advanced";
  if (program.includes("Bachelor of Architecture")) return "arch";
  return program.includes("Bachelor of Planning") ? "plan" : "main";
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

/**
 * B.Arch and B.Planning lists are short and jump more: the same check gave 80 / 46 / 23 / 11%. So each label goes one
 * step down, the last one is not shown, and these are the shares for the labels as shown.
 */
export const CHANCE_HELD_PAPER2: Partial<Record<Chance, number>> = { good: 80, maybe: 45, low: 20 };
const PAPER2: Record<Chance, Chance | null> = { high: "good", good: "maybe", maybe: "low", low: null };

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
  exam: RankList;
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
    const program = d.programs[p];
    if (rankListOf(kind, program) !== q.exam || (q.kind && kind !== q.kind)) continue;
    if (pool === "F" && !q.female) continue;
    const rank = seat === "OPEN" ? q.rank : seat === `${q.category} (PwD)` ? q.pwdRank : seat === q.category ? q.categoryRank : null;
    if (rank === null || !quotaOpen(quota, institute, home, q.state)) continue;
    if (words.length && !words.every((w) => program.toLowerCase().includes(w))) continue;
    const plain = chanceOf(rank, closing, before);
    const list = plain && (q.exam === "arch" || q.exam === "plan") ? PAPER2[plain] : plain;
    if (!list) continue;
    const chance = seat.endsWith("(PwD)") ? CAUTIOUS[list] : list;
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
