"use server";

import { JEE_CATEGORIES, RANK_LISTS, reachableSeats, statesOf, CHANCES, type Chance, type InstituteKind, type JeeCategory, type RankList, type Reach } from "@/lib/admissions/josaa";
import { JOSAA } from "@/lib/admissions/josaaServer";
import { JEE_MARKS_MIN, rankFromMarks, rankFromPercentile, showPercentile } from "@/lib/admissions/jeeRank";
import { BIHAR_CATEGORIES, FITS, otherSeats, type BiharCategory, type Fit, type OtherSeat, type OtherSource } from "@/lib/admissions/otherSeats";
import { OTHER } from "@/lib/admissions/otherServer";
import { parseRank } from "@/lib/admissions/reachable";
import { getSessionUser } from "@/lib/auth/dal";
import type { MsgKey } from "@/lib/i18n";

/** Lines sent per chance group, and per group of a state's list. */
const SHOW = 40;
const SHOW_OTHER = 25;

export interface JeeCollegesState {
  error?: MsgKey;
  rank?: number;
  exam?: RankList;
  /** Set when the rank was worked out from a percentile or from marks. */
  range?: { from: "percentile" | "marks"; best: number; mid: number; worst: number; pLow?: string; pHigh?: string };
  onlyOpen?: boolean;
  groups?: { chance: Chance; total: number; seats: Reach[] }[];
  others?: { source: OtherSource; total: number; groups: { fit: Fit; total: number; seats: OtherSeat[] }[] }[];
  state?: string;
}

/** Nothing the student types here (rank, category, disability, state) is stored or logged on the server, or put in the address. */
export async function findJeeColleges(_prev: JeeCollegesState, fd: FormData): Promise<JeeCollegesState> {
  if (!(await getSessionUser())) return { error: "jcoError" };
  const s = (k: string) => String(fd.get(k) ?? "").trim();
  const exam = (RANK_LISTS as readonly string[]).includes(s("exam")) ? (s("exam") as RankList) : "main";
  const typed = parseRank(s("rank"));
  if (s("rank") !== "" && !typed) return { error: "jcoBadNumber" };

  let range: JeeCollegesState["range"];
  if (!typed && exam === "main" && s("percentile") !== "") {
    const r = rankFromPercentile(Number(s("percentile")));
    if (!r) return { error: "jcoBadNumber" };
    range = { from: "percentile", ...r };
  } else if (!typed && exam === "main" && s("marks") !== "") {
    const marks = Number(s("marks"));
    if (!Number.isInteger(marks) || marks < -75 || marks > 300) return { error: "jcoBadMarks" };
    if (marks < JEE_MARKS_MIN) return { error: "jcoLowMarks" };
    const r = rankFromMarks(marks)!;
    range = { from: "marks", best: r.best, mid: r.mid, worst: r.worst, pLow: showPercentile(r.pLow), pHigh: showPercentile(r.pHigh) };
  }
  const use = s("use") === "best" || s("use") === "worst" ? (s("use") as "best" | "worst") : "mid";
  const rank = typed ?? range?.[use];
  if (!rank) return { error: exam === "main" ? "jcoNeedRank" : "jcoNeedRankOther" };

  const category = (JEE_CATEGORIES as readonly string[]).includes(s("category")) ? (s("category") as JeeCategory) : "OPEN";
  const categoryRank = category === "OPEN" ? null : parseRank(s("categoryRank"));
  const pwdRank = parseRank(s("pwdRank"));
  if ((category !== "OPEN" && s("categoryRank") !== "" && !categoryRank) || (s("pwdRank") !== "" && !pwdRank)) return { error: "jcoBadNumber" };
  const state = s("state");
  if (!statesOf(JOSAA).includes(state)) return { error: "jcoNeedState" };
  const female = s("gender") === "female";
  const branch = s("branch").slice(0, 60);
  const kind = (["NIT", "IIIT", "GFTI"] as string[]).includes(s("kind")) && exam === "main" ? (s("kind") as InstituteKind) : null;
  const all = reachableSeats(JOSAA, { exam, rank, category, categoryRank, pwdRank, state, female, kind, branch });

  const biharRank = state === "Bihar" && exam === "main" ? parseRank(s("biharRank")) : null;
  const biharCategoryRank = parseRank(s("biharCategoryRank"));
  if (state === "Bihar" && ((s("biharRank") !== "" && !biharRank && exam === "main") || (s("biharCategoryRank") !== "" && !biharCategoryRank))) return { error: "jcoBadNumber" };
  const bihar = biharRank
    ? { rank: biharRank, category: (BIHAR_CATEGORIES as readonly string[]).includes(s("biharCategory")) ? (s("biharCategory") as BiharCategory) : "OPEN", categoryRank: biharCategoryRank }
    : null;

  return {
    rank,
    exam,
    range,
    state,
    onlyOpen: category !== "OPEN" && !categoryRank,
    groups: CHANCES.map((chance) => {
      const seats = all.filter((r) => r.chance === chance);
      return { chance, total: seats.length, seats: seats.slice(0, SHOW) };
    }).filter((g) => g.total > 0),
    others: otherSeats(OTHER, { exam, rank, category, state, female, branch, bihar }).map((o) => ({
      source: o.source,
      total: o.seats.length,
      groups: FITS.map((fit) => {
        const seats = o.seats.filter((x) => x.fit === fit);
        return { fit, total: seats.length, seats: seats.slice(0, SHOW_OTHER) };
      }).filter((g) => g.total > 0),
    })),
  };
}
