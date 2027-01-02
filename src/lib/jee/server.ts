import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { EXAM_SUBJECTS, JEE_MAIN_PATTERN, type JeeGoal, type SubjectId } from "@/config/neetPattern";
import { predictSections, type SectionsPrediction } from "@/lib/agents/predictor";
import type { Lang } from "@/lib/i18n";
import { getSupabaseServer } from "@/lib/supabaseServer";
import { predictAdvanced } from "./advancedPredict";
import { getAdvancedCounts, getBuilderChapters } from "@/lib/tests/builder";
import type { MarkingResult, QuestionResult } from "@/lib/types";
import { chapterStats, jeePlan, jeeSummary, weakestChapters, type ChapterStat, type JeeAttempt } from "./progress";

/** The student's submitted JEE tests, newest first. `db`: the student's own client (RLS) or the service role (jobs). */
export async function loadJeeAttempts(db: SupabaseClient, studentId: string): Promise<JeeAttempt[]> {
  const { data } = await db
    .from("attempts")
    .select("id, submitted_at, result, tests!inner(title, exam)")
    .eq("student_id", studentId)
    .not("submitted_at", "is", null)
    .not("result", "is", null)
    .in("tests.exam", ["jee-main", "jee-advanced"])
    .order("submitted_at", { ascending: false })
    .limit(100);
  return (data ?? []).map((r) => {
    const test = r.tests as unknown as { title: string; exam: string };
    return { id: r.id as string, title: test.title, exam: test.exam, submittedAt: r.submitted_at as string, result: r.result as MarkingResult };
  });
}

/** Chapter weights of JEE Advanced come from the papers since it has this name; older IIT-JEE papers had another syllabus. */
export const ADVANCED_SINCE = 2013;

/** Chapters with their weight and the student's own result, for one goal: JEE Advanced counts only JEE Advanced questions and answers. */
export async function loadJeeStats(attempts: JeeAttempt[], lang: Lang, goal: JeeGoal = "main"): Promise<ChapterStat[]> {
  const chapters = await getBuilderChapters(lang, "jee-main");
  if (goal === "main") return chapterStats(attempts, chapters);
  const counts = await getAdvancedCounts(ADVANCED_SINCE);
  return chapterStats(attempts.filter((a) => a.exam === "jee-advanced"), chapters.map((c) => ({ ...c, available: counts[c.id] ?? 0 })));
}

/** A JEE student's plan and progress from their own submitted JEE tests (read as the student, RLS). */
export async function getJeeStudy(studentId: string, lang: Lang, goal: JeeGoal = "main") {
  const attempts = await loadJeeAttempts(await getSupabaseServer(), studentId);
  const subjects = EXAM_SUBJECTS["jee-main"];
  const stats = await loadJeeStats(attempts, lang, goal);
  return { tests: attempts.length, stats, plan: jeePlan(stats, subjects), weakest: weakestChapters(stats), summary: jeeSummary(attempts, stats, subjects), prediction: jeePrediction(attempts, stats), advanced: goal === "advanced" ? predictAdvanced(attempts) : null };
}

const RECENT_DAYS = 60;

/** Score range out of 300 from the last 60 days of JEE Main questions; a chapter weighs its share of the official questions. */
export function jeePrediction(attempts: JeeAttempt[], stats: ChapterStat[], now = Date.now()): SectionsPrediction {
  const recent = attempts.filter((a) => a.exam !== "jee-advanced" && Date.parse(a.submittedAt) >= now - RECENT_DAYS * 86_400_000).map((a) => a.result);
  return predictSections(
    recent,
    JEE_MAIN_PATTERN.sections.map((s) => ({ subject: s.subject, questions: s.questions, weights: new Map(stats.filter((c) => c.subject === s.subject).map((c) => [c.id, c.available])) })),
    JEE_MAIN_PATTERN.marking.correct,
    JEE_MAIN_PATTERN.marking.wrong,
  );
}

export interface JeeMistake {
  attemptId: string;
  testTitle: string;
  subject: SubjectId;
  result: QuestionResult;
  picture: string | null;
  stem: string;
}

export const JEE_NOTEBOOK_LIMIT = 60;

/** Every JEE question whose newest answer is still wrong, newest first, with NTA's / IIT's picture of it. */
export async function getJeeMistakes(studentId: string, lang: Lang): Promise<JeeMistake[]> {
  const supabase = await getSupabaseServer();
  const seen = new Set<string>();
  const wrong: JeeMistake[] = [];
  for (const a of await loadJeeAttempts(supabase, studentId)) {
    for (const q of a.result.questions) {
      if ((q.outcome !== "wrong" && q.outcome !== "correct") || seen.has(q.questionId)) continue;
      seen.add(q.questionId);
      if (q.outcome === "wrong" && wrong.length < JEE_NOTEBOOK_LIMIT) wrong.push({ attemptId: a.id, testTitle: a.title, subject: q.subject, result: q, picture: null, stem: "" });
    }
  }
  if (!wrong.length) return [];
  const { data } = await supabase.from("questions").select("id, stem_en, diagram_path, diagram_path_hi").in("id", wrong.map((w) => w.result.questionId));
  const by = new Map((data ?? []).map((q) => [q.id as string, q]));
  return wrong.map((w) => {
    const q = by.get(w.result.questionId);
    return { ...w, picture: ((lang === "hi" && q?.diagram_path_hi) || q?.diagram_path || null) as string | null, stem: (q?.stem_en as string | null) ?? "" };
  });
}
