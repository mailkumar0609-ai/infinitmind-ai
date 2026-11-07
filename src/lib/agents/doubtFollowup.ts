/**
 * Doubt follow-up agent: a doubt counts as solved only when the student can answer a NEW question on it. Pure.
 *
 *   record     after a doubt is answered, the approved questions linked to the NCERT passages the answer used are
 *              saved as candidates (never the question the student photographed itself)
 *   follow up  from the NEXT day (sleep on it first), within FOLLOWUP.windowDays, one candidate comes in the daily
 *              mission: one the student has not answered before if possible; at most FOLLOWUP.perMission a day,
 *              newest doubts first
 *   outcome    right → passed; wrong → one more try with another question FOLLOWUP.retryAfterDays later; wrong
 *              again → failed (the teach-first and memory agents take over from the wrong answers)
 */
export const FOLLOWUP = { perMission: 2, windowDays: 7, retryAfterDays: 2, maxTries: 2, maxCandidates: 12 } as const;

export interface DoubtRow {
  id: string;
  askedDay: string; // India date the doubt was asked
  status: "pending" | "retry";
  candidates: string[];
  tries: number;
  dueOn: string | null;
  /** questions already used for this doubt */
  used: string[];
}

const addDays = (d: string, n: number) => new Date(Date.parse(`${d}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

export function isExpired(d: Pick<DoubtRow, "askedDay">, today: string): boolean {
  return d.askedDay < addDays(today, -FOLLOWUP.windowDays);
}

export function followupPicks(doubts: DoubtRow[], ctx: { today: string; seen: Set<string>; inMission: Set<string> }): { doubtId: string; questionId: string }[] {
  const used = new Set(ctx.inMission);
  const out: { doubtId: string; questionId: string }[] = [];
  const eligible = doubts
    .filter((d) => d.askedDay < ctx.today && !isExpired(d, ctx.today) && (d.status === "pending" || (d.dueOn !== null && d.dueOn <= ctx.today)))
    .sort((a, b) => b.askedDay.localeCompare(a.askedDay) || a.id.localeCompare(b.id));
  for (const d of eligible) {
    if (out.length >= FOLLOWUP.perMission) break;
    const options = d.candidates.filter((q) => !used.has(q) && !d.used.includes(q));
    const q = options.find((x) => !ctx.seen.has(x)) ?? options[0];
    if (!q) continue;
    used.add(q);
    out.push({ doubtId: d.id, questionId: q });
  }
  return out;
}

export type FollowupOutcome = { status: "passed" } | { status: "retry"; dueOn: string } | { status: "failed" };

export function followupOutcome(correct: boolean, triesBefore: number, today: string): FollowupOutcome {
  if (correct) return { status: "passed" };
  return triesBefore + 1 >= FOLLOWUP.maxTries ? { status: "failed" } : { status: "retry", dueOn: addDays(today, FOLLOWUP.retryAfterDays) };
}
