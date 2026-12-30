"use server";

import { JEE_CATEGORIES, rankFromPercentile, reachableSeats, statesOf, CHANCES, type Chance, type InstituteKind, type JeeCategory, type Reach } from "@/lib/admissions/josaa";
import { JOSAA } from "@/lib/admissions/josaaServer";
import { parseRank } from "@/lib/admissions/reachable";
import { getSessionUser } from "@/lib/auth/dal";
import type { MsgKey } from "@/lib/i18n";

/** Lines sent per chance group. */
const SHOW = 40;

export interface JeeCollegesState {
  error?: MsgKey;
  rank?: number;
  estimated?: boolean;
  onlyOpen?: boolean;
  groups?: { chance: Chance; total: number; seats: Reach[] }[];
}

/** Nothing the student types here (rank, category, disability, state) is stored, logged or put in the address. */
export async function findJeeColleges(_prev: JeeCollegesState, fd: FormData): Promise<JeeCollegesState> {
  if (!(await getSessionUser())) return { error: "jcoError" };
  const s = (k: string) => String(fd.get(k) ?? "").trim();
  const exam = s("exam") === "advanced" ? "advanced" : "main";
  const pct = exam === "main" && s("percentile") !== "" ? rankFromPercentile(Number(s("percentile"))) : null;
  const typed = parseRank(s("rank"));
  if ((s("rank") !== "" && !typed) || (exam === "main" && s("percentile") !== "" && !pct)) return { error: "jcoBadNumber" };
  const rank = typed ?? pct;
  if (!rank) return { error: exam === "main" ? "jcoNeedRank" : "jcoNeedRankAdv" };
  const category = (JEE_CATEGORIES as readonly string[]).includes(s("category")) ? (s("category") as JeeCategory) : "OPEN";
  const categoryRank = category === "OPEN" ? null : parseRank(s("categoryRank"));
  const pwdRank = parseRank(s("pwdRank"));
  if ((category !== "OPEN" && s("categoryRank") !== "" && !categoryRank) || (s("pwdRank") !== "" && !pwdRank)) return { error: "jcoBadNumber" };
  if (!statesOf(JOSAA).includes(s("state"))) return { error: "jcoNeedState" };
  const kind = (["NIT", "IIIT", "GFTI"] as string[]).includes(s("kind")) && exam === "main" ? (s("kind") as InstituteKind) : null;
  const all = reachableSeats(JOSAA, { exam, rank, category, categoryRank, pwdRank, state: s("state"), female: s("gender") === "female", kind, branch: s("branch").slice(0, 60) });
  return {
    rank,
    estimated: !typed,
    onlyOpen: category !== "OPEN" && !categoryRank,
    groups: CHANCES.map((chance) => {
      const seats = all.filter((r) => r.chance === chance);
      return { chance, total: seats.length, seats: seats.slice(0, SHOW) };
    }).filter((g) => g.total > 0),
  };
}
