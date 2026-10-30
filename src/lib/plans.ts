import { PLAN_IDS, PLANS, TRIAL_PLAN, type PlanId } from "@/config/plans";
import type { AiKind } from "@/config/content";

export const AI_KINDS: AiKind[] = ["tutor", "explain", "agent"];

export interface PlanRow {
  plan: string | null;
  plan_until: string | null;
  trial_ends_at: string | null;
}

export interface PlanState {
  plan: PlanId;
  source: "paid" | "trial" | "free";
  until: Date | null;
}

/** The plan in force now: a paid plan that has not ended, else the trial, else Free. */
export function effectivePlan(row: PlanRow | null | undefined, now = new Date()): PlanState {
  const paidUntil = row?.plan_until ? new Date(row.plan_until) : null;
  if ((row?.plan === "plus" || row?.plan === "pro") && paidUntil && paidUntil > now) {
    return { plan: row.plan, source: "paid", until: paidUntil };
  }
  const trial = row?.trial_ends_at ? new Date(row.trial_ends_at) : null;
  if (trial && trial > now) return { plan: TRIAL_PLAN, source: "trial", until: trial };
  return { plan: "free", source: "free", until: null };
}

/** Whole days left, counting a part day as one (0 once it has ended). */
export function daysLeft(until: Date, now = new Date()): number {
  return Math.max(0, Math.ceil((until.getTime() - now.getTime()) / 86_400_000));
}

/** India date (YYYY-MM-DD), optionally shifted by whole days. */
export function istDay(now = new Date(), offsetDays = 0): string {
  return new Date(now.getTime() + 5.5 * 3_600_000 + offsetDays * 86_400_000).toISOString().slice(0, 10);
}

export type UsageRow = { day: string } & Record<AiKind, number>;

export interface UsageSummary {
  today: Record<AiKind, number>;
  activeDays: number;
  avg: Record<AiKind, number>;
}

/** Today's counts and the average per active day over the given rows (ai_usage). */
export function summarizeUsage(rows: UsageRow[], today: string): UsageSummary {
  const zero = (): Record<AiKind, number> => ({ tutor: 0, explain: 0, agent: 0 });
  const t = rows.find((r) => r.day === today);
  const active = rows.filter((r) => AI_KINDS.some((k) => Number(r[k]) > 0));
  const avg = zero();
  for (const k of AI_KINDS) {
    avg[k] = active.length ? active.reduce((a, r) => a + Number(r[k]), 0) / active.length : 0;
  }
  const todayCounts = zero();
  for (const k of AI_KINDS) todayCounts[k] = Number(t?.[k] ?? 0);
  return { today: todayCounts, activeDays: active.length, avg };
}

/** The cheapest plan whose daily limits cover the student's average day. */
export function suggestPlan(avg: Record<AiKind, number>): PlanId {
  return PLAN_IDS.find((p) => AI_KINDS.every((k) => avg[k] <= PLANS[p].limits[k])) ?? "pro";
}
