import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { getSupabaseAdminServer } from "@/lib/supabaseServer";
import { examDate, examYearFor } from "@/config/tracks";
import { planToGoal, type GoalPlan } from "@/lib/agents/goalAgent";
import type { PaperPrediction } from "@/lib/agents/predictor";

/**
 * Server side of the Goal Agent: reads ONE student's target, study hours, exam year and their stored score prediction
 * (prediction_cache, refreshed whenever they open Today), then plans. Service role, always scoped to the student id.
 */
export async function goalFor(studentId: string, now = new Date(), db: SupabaseClient = getSupabaseAdminServer()): Promise<GoalPlan> {
  const [{ data: p }, { data: cache }] = await Promise.all([
    db.from("profiles").select("target_score, daily_study_hours, study_stage, target_year").eq("id", studentId).maybeSingle(),
    db.from("prediction_cache").select("payload").eq("student_id", studentId).maybeSingle(),
  ]);
  const pred = (cache?.payload as PaperPrediction | undefined) ?? null;
  const year = examYearFor(p?.study_stage ?? "class12", p?.target_year ?? null, now);
  const daysToExam = Math.max(0, Math.ceil((examDate(year).getTime() - now.getTime()) / 86_400_000));
  return planToGoal({
    target: (p?.target_score as number | null) ?? null,
    prediction: pred && pred.low !== null && pred.high !== null ? { low: pred.low, high: pred.high, max: pred.maxScore } : null,
    gains: (pred?.gains ?? []).map((g) => ({ chapterId: g.chapterId, marks: g.marks })),
    daysToExam,
    dailyHours: (p?.daily_study_hours as number | null) ?? null,
  });
}
