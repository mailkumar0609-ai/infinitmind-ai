import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { getSupabaseServer } from "@/lib/supabaseServer";
import { indiaDate } from "@/lib/agents/studyAgent";
import { wellbeingNudge, type ActivityDay, type TestScore, type WellbeingNudge } from "@/lib/agents/wellbeing";
import type { MarkingResult } from "@/lib/types";

const WINDOW_DAYS = 21;

/** The student's own activity and test scores, run through the burnout rules. Nothing leaves the server. */
export async function getWellbeingNudge(studentId: string, now = new Date(), db?: SupabaseClient): Promise<WellbeingNudge> {
  // the page reads as the student; the coordinator passes the service role (always filtered by this student id)
  const supabase = db ?? (await getSupabaseServer());
  const since = new Date(now.getTime() - WINDOW_DAYS * 86_400_000).toISOString();
  const [attempts, ai] = await Promise.all([
    supabase.from("attempts").select("started_at, submitted_at, result").eq("student_id", studentId).gte("started_at", since).limit(500),
    supabase.from("ai_usage").select("day").eq("student_id", studentId).gte("day", since.slice(0, 10)).limit(500),
  ]);

  const activeDays = new Set<string>();
  for (const a of attempts.data ?? []) activeDays.add(indiaDate(new Date(a.started_at as string)));
  for (const u of ai.data ?? []) activeDays.add(u.day as string);

  const days: ActivityDay[] = [];
  for (let i = WINDOW_DAYS - 1; i >= 0; i--) {
    const day = indiaDate(new Date(now.getTime() - i * 86_400_000));
    days.push({ day, active: activeDays.has(day) });
  }

  const scores: TestScore[] = [];
  for (const a of attempts.data ?? []) {
    const r = a.result as MarkingResult | null;
    if (!r?.total || !a.submitted_at || r.total.maxScore <= 0) continue;
    scores.push({ at: a.submitted_at as string, percent: (100 * r.total.score) / r.total.maxScore });
  }
  return wellbeingNudge(days, scores);
}
