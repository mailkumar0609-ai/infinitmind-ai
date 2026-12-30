import "server-only";
import { EXAM_SUBJECTS } from "@/config/neetPattern";
import type { Lang } from "@/lib/i18n";
import { getSupabaseServer } from "@/lib/supabaseServer";
import { getBuilderChapters } from "@/lib/tests/builder";
import type { MarkingResult } from "@/lib/types";
import { chapterStats, jeePlan, jeeSummary, weakestChapters, type JeeAttempt } from "./progress";

/** A JEE student's plan and progress from their own submitted JEE tests (read as the student, RLS). */
export async function getJeeStudy(studentId: string, lang: Lang) {
  const supabase = await getSupabaseServer();
  const [{ data: rows }, chapters] = await Promise.all([
    supabase
      .from("attempts")
      .select("id, submitted_at, result, tests!inner(title, exam)")
      .eq("student_id", studentId)
      .not("submitted_at", "is", null)
      .not("result", "is", null)
      .in("tests.exam", ["jee-main", "jee-advanced"])
      .order("submitted_at", { ascending: false })
      .limit(40),
    getBuilderChapters(lang, "jee-main"),
  ]);
  const attempts: JeeAttempt[] = (rows ?? []).map((r) => ({
    id: r.id as string,
    title: (r.tests as unknown as { title: string }).title,
    submittedAt: r.submitted_at as string,
    result: r.result as MarkingResult,
  }));
  const subjects = EXAM_SUBJECTS["jee-main"];
  const stats = chapterStats(attempts, chapters);
  return { tests: attempts.length, stats, plan: jeePlan(stats, subjects), weakest: weakestChapters(stats), summary: jeeSummary(attempts, stats, subjects) };
}
