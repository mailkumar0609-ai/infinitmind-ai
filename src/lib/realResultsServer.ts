import "server-only";
import { cacheLife } from "next/cache";
import { getSupabaseAdminServer, getSupabaseServer } from "@/lib/supabaseServer";
import type { ResultExam, Shown } from "@/lib/realResults";

const todayIST = () => new Date(Date.now() + 5.5 * 3_600_000).toISOString().slice(0, 10);

/** Keeps the range a student was shown today, so that it can be held against the real result. Only for students we may track. */
export async function keepPrediction(studentId: string, exam: ResultExam, p: { enoughData: boolean; score: number | null; low: number | null; high: number | null; maxScore: number }): Promise<void> {
  if (!p.enoughData || p.score === null || p.low === null || p.high === null) return;
  const row = { student_id: studentId, exam, day: todayIST(), low: Math.round(p.low), mid: Math.round(Math.min(p.high, Math.max(p.low, p.score))), high: Math.round(p.high), max_score: p.maxScore };
  const { error } = await getSupabaseAdminServer().from("score_predictions").upsert(row, { onConflict: "student_id,exam,day" });
  if (error) console.error("[prediction] not kept", error.message);
}

/** The student's own results and the ranges shown to them (RLS). */
export async function myResults(exams: ResultExam[]) {
  const db = await getSupabaseServer();
  const [{ data: results }, { data: shown }] = await Promise.all([
    db.from("real_results").select("exam, exam_date, score, max_score").in("exam", exams).order("exam_date", { ascending: false }).limit(10),
    db.from("score_predictions").select("exam, day, low, mid, high").in("exam", exams).order("day", { ascending: false }).limit(400),
  ]);
  return { results: (results ?? []) as { exam: ResultExam; exam_date: string; score: number; max_score: number }[], shown: (shown ?? []) as (Shown & { exam: ResultExam })[] };
}

export interface RecordRow { exam: ResultExam; results: number; inside: number | null; above: number | null; below: number | null; mean_gap: number | null }
/** Counts only, for the public page. */
export async function predictionRecord(): Promise<RecordRow[] | null> {
  "use cache";
  cacheLife("hours");
  try {
    const { data, error } = await getSupabaseAdminServer().rpc("prediction_record");
    return error ? null : ((data ?? []) as RecordRow[]);
  } catch {
    return null; // a build without the database
  }
}
