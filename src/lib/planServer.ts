import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { effectivePlan, istDay, summarizeUsage, type PlanState, type UsageRow, type UsageSummary } from "@/lib/plans";

/** The student's plan now (paid, trial or Free). Works with the student's client (RLS) or the admin client. */
export async function getPlanState(db: SupabaseClient, studentId: string, now = new Date()): Promise<PlanState> {
  const { data } = await db.from("profiles").select("plan, plan_until, trial_ends_at").eq("id", studentId).maybeSingle();
  return effectivePlan(data, now);
}

/** Today's AI usage and the average over the last 7 India days. */
export async function getUsage(db: SupabaseClient, studentId: string, now = new Date()): Promise<UsageSummary> {
  const { data } = await db
    .from("ai_usage")
    .select("day, tutor, explain, agent")
    .eq("student_id", studentId)
    .gte("day", istDay(now, -6));
  return summarizeUsage((data ?? []) as UsageRow[], istDay(now));
}
