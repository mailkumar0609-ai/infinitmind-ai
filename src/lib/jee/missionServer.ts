import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { CHAPTER_TEST_PATTERN, EXAM_MINUTES_PER_QUESTION, EXAM_SUBJECTS, JEE_MAIN_PATTERN } from "@/config/neetPattern";
import { jeeYearFor, daysBetween, nextJeeMain } from "@/config/jeeDates";
import { pickQuestions } from "@/lib/agents/testBuilder";
import { indiaDate, type FocusConcept, type PastMission } from "@/lib/agents/studyAgent";
import { mistakeQueue } from "@/lib/practiceInsights";
import { getExamPool } from "@/lib/tests/builder";
import { decideJeeMission, jeeMissionQuestions } from "./mission";
import { isFullJeeMain } from "./progress";
import { loadJeeAttempts, loadJeeStats } from "./server";

/** Makes today's mission of a JEE student. The caller (ensureTodayMission) has checked consent and that none exists. */
export async function createJeeMission(db: SupabaseClient, studentId: string, today: string): Promise<{ outcome: "created" | "exists" | "no_questions"; kind: string; questions: number }> {
  const [attempts, { data: rows }, { data: profile }, pool] = await Promise.all([
    loadJeeAttempts(db, studentId),
    db.from("daily_missions").select("mission_date, kind, status, focus").eq("student_id", studentId).order("mission_date", { ascending: false }).limit(30),
    db.from("profiles").select("preferred_language, study_stage, target_year").eq("id", studentId).maybeSingle(),
    getExamPool("jee-main", studentId),
  ]);
  const lang = profile?.preferred_language === "hi" ? "hi" : "en";
  const stats = await loadJeeStats(attempts, lang);
  const subjects = EXAM_SUBJECTS["jee-main"];
  const inPool = new Set(pool.map((q) => q.id));
  const due = mistakeQueue(
    attempts.flatMap((a) => a.result.questions.filter((q) => q.outcome === "correct" || q.outcome === "wrong").map((q) => ({ questionId: q.questionId, at: a.submittedAt, correct: q.outcome === "correct" }))),
    new Date(),
  ).due.map((d) => d.questionId).filter((id) => inPool.has(id));
  const missions: PastMission[] = (rows ?? []).map((m) => ({
    date: m.mission_date as string,
    kind: m.kind as PastMission["kind"],
    status: m.status as PastMission["status"],
    focusIds: ((m.focus as FocusConcept[] | null) ?? []).map((f) => f.conceptId),
  }));
  const full = attempts.filter(isFullJeeMain).map((a) => indiaDate(new Date(a.submittedAt))).sort();
  const next = nextJeeMain(jeeYearFor(today, (profile?.target_year as number | null) ?? null, profile?.study_stage === "class11"), today);
  const d = decideJeeMission({ today, subjects, stats, due, missions, tests: attempts.length, lastFullPaper: full.at(-1) ?? null, daysToExam: next ? daysBetween(today, next.from) : null });

  const mock = d.kind === "mock";
  const ids = mock ? pickQuestions(pool, { kind: "mock", sections: JEE_MAIN_PATTERN.sections }).ids : jeeMissionQuestions(d, pool, subjects);
  if (ids.length < Math.min(10, d.size)) return { outcome: "no_questions", kind: d.kind, questions: ids.length };

  const label = new Date(`${today}T00:00:00Z`).toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "UTC" });
  const { data: test, error } = await db
    .from("tests")
    .insert({
      kind: mock ? "mock" : "daily",
      pattern_id: mock ? JEE_MAIN_PATTERN.id : CHAPTER_TEST_PATTERN.id,
      title: mock ? `Daily mission · ${label} · JEE Main mock (${ids.length} questions)` : `Daily mission · ${label} (${ids.length} questions)`,
      created_for: studentId,
      duration_min: mock ? JEE_MAIN_PATTERN.durationMin : Math.round(ids.length * EXAM_MINUTES_PER_QUESTION["jee-main"]),
      exam: "jee-main",
    })
    .select("id")
    .single();
  if (error || !test) throw new Error("could not create the JEE mission test");
  const { error: e2 } = await db.from("test_questions").insert(ids.map((question_id, i) => ({ test_id: test.id, question_id, position: i + 1 })));
  const focus: FocusConcept[] = d.focus.map((c) => ({ conceptId: c.id, chapterId: c.id, name: c.name, mastery: c.accuracy ?? 0, probability: 0 }));
  const { error: e3 } = e2 ? { error: e2 } : await db.from("daily_missions").insert({ student_id: studentId, mission_date: today, kind: d.kind, test_id: test.id, focus, reasons: d.reasons, review_count: d.reviewIds.length });
  if (e3) {
    await db.from("tests").delete().eq("id", test.id);
    if (e2) throw new Error("could not add questions to the JEE mission test");
    return { outcome: "exists", kind: d.kind, questions: ids.length }; // another request made today's mission first
  }
  return { outcome: "created", kind: d.kind, questions: ids.length };
}
