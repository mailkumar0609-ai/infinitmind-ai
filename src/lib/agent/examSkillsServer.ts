import "server-only";
import { withDiagrams } from "@/lib/agents/diagrams";
import type { SupabaseClient } from "@supabase/supabase-js";
import { getSupabaseAdminServer } from "@/lib/supabaseServer";
import { NEET_UG_PATTERN, type SubjectGroup } from "@/config/neetPattern";
import { partQuestions } from "@/lib/agents/predictor";
import { odds, strategy, type Odds, type Strategy } from "@/lib/agents/examSkills";
import { cachedApprovedQuestions, createQuestionListTest } from "@/lib/tests/builder";
import type { MarkingResult } from "@/lib/types";

/** A full paper or the Biology half counts as a mock for exam skills (the same rule as the Mock Analyst). */
const FULL = 85;
const LAST_MOCKS = 3;
export const DRILL_QUESTIONS = 20;
/** The pace drill gives 45 seconds a question: faster than the exam's 60, to train speed on chapters already known. */
export const DRILL_MINUTES_PER_QUESTION = 0.75;
const STRONG_FROM = 0.6;

/** The student's recent full mocks (newest first). Service role, always filtered by the student. */
async function recentMocks(db: SupabaseClient, studentId: string): Promise<MarkingResult[]> {
  const { data } = await db
    .from("attempts")
    .select("result, tests!inner(kind)")
    .eq("student_id", studentId)
    .eq("tests.kind", "mock")
    .not("result", "is", null)
    .order("submitted_at", { ascending: false })
    .limit(8);
  return (data ?? []).map((a) => a.result as MarkingResult).filter((r) => r.questions.length >= FULL).slice(0, LAST_MOCKS);
}

export async function examStrategyFor(studentId: string, db: SupabaseClient = getSupabaseAdminServer()): Promise<{ strategy: Strategy | null; odds: Odds; mocks: number }> {
  const mocks = await recentMocks(db, studentId);
  const groups: SubjectGroup[] = ["physics", "chemistry", "biology"];
  const paper = { questions: Object.fromEntries(groups.map((g) => [g, partQuestions(g)])) as Record<SubjectGroup, number>, minutes: NEET_UG_PATTERN.durationMin };
  return { strategy: strategy(mocks, paper), odds: odds(mocks), mocks: mocks.length };
}

/**
 * Pace drill: 20 questions at 45 seconds each from chapters the student already gets right (accuracy ≥ 60% with 3+
 * answers), never seen in the last 30 days, mixed across subjects — the skill trained is speed, not new knowledge.
 */
export async function buildPaceDrill(studentId: string, db: SupabaseClient = getSupabaseAdminServer()) {
  const [{ data: cache }, { data: seenRows }] = await Promise.all([
    db.from("prediction_cache").select("payload").eq("student_id", studentId).maybeSingle(),
    db.from("attempts").select("result").eq("student_id", studentId).not("result", "is", null).gte("submitted_at", new Date(Date.now() - 30 * 86_400_000).toISOString()),
  ]);
  const chapters = ((cache?.payload as { chapters?: { chapterId: string; accuracy: number; answered: number }[] } | null)?.chapters ?? [])
    .filter((c) => c.answered >= 3 && c.accuracy >= STRONG_FROM)
    .map((c) => c.chapterId);
  const seen = new Set((seenRows ?? []).flatMap((a) => ((a.result as MarkingResult).questions ?? []).map((q) => q.questionId)));
  const pool = (await cachedApprovedQuestions()).filter((q) => !seen.has(q.id));
  const strong = new Set(chapters);
  const from = strong.size ? pool.filter((q) => strong.has(q.chapter_id)) : pool;
  // mix: round-robin across chapters, a stable order (by id) inside each
  const byChapter = new Map<string, string[]>();
  for (const q of [...from].sort((a, b) => a.id.localeCompare(b.id))) byChapter.set(q.chapter_id, [...(byChapter.get(q.chapter_id) ?? []), q.id]);
  const lists = [...byChapter.values()];
  const ids: string[] = [];
  for (let i = 0; ids.length < DRILL_QUESTIONS && lists.some((l) => l.length > i); i++) for (const l of lists) if (l[i] && ids.length < DRILL_QUESTIONS) ids.push(l[i]);
  const drill = withDiagrams(
    ids,
    pool.map((q) => ({ id: q.id, subject: q.subject_id, chapterId: q.chapter_id, diagram: q.has_diagram, seen: false })),
    { anyChapter: !strong.size },
  );
  ids.splice(0, ids.length, ...drill);
  if (ids.length < 10) return { ok: false as const, error: "errNotEnough" as const };
  return createQuestionListTest(studentId, ids, "Pace drill", DRILL_MINUTES_PER_QUESTION);
}
