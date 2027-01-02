import "server-only";
import { cacheLife } from "next/cache";
import { JEE_ADVANCED_MOCK, JEE_ADVANCED_PATTERN, type SubjectId } from "@/config/neetPattern";
import { advancedMockTitle, advancedTotal, parseAdvancedMock, pickAdvancedMock, type AdvancedQuestion, type AdvancedTotal } from "@/lib/agents/advancedMock";
import { pageAll } from "@/lib/db/pageAll";
import { getSupabaseAdminServer, getSupabaseServer } from "@/lib/supabaseServer";
import { MAX_BUILDS_PER_DAY } from "@/lib/tests/builder";
import type { MarkingResult } from "@/lib/types";

/** Official questions with a usable key and a chapter of the current syllabus. Shared by all students. */
export async function mockPool(): Promise<AdvancedQuestion[]> {
  "use cache";
  cacheLife("minutes");
  const db = getSupabaseAdminServer();
  const rows = await pageAll<{ id: string; subject_id: string; chapter_id: string; multi_correct: boolean; answer_numeric: string | null; marks_correct: number | null }>((a, b) =>
    db
      .from("questions")
      .select("id, subject_id, chapter_id, multi_correct, answer_numeric, marks_correct")
      .eq("exam", "jee-advanced")
      .eq("status", "approved")
      .neq("key_status", "disputed")
      .or("answer.not.is.null,answer_numeric.not.is.null,answer_multi.not.is.null")
      .like("chapter_id", "%-ch%")
      .order("id")
      .range(a, b),
  );
  return rows.map((q) => ({ id: q.id, subject: q.subject_id as SubjectId, chapterId: q.chapter_id, kind: q.multi_correct ? "multi" : q.answer_numeric !== null ? "num" : "one", marks: q.marks_correct, year: Number(q.id.slice(0, 4)) }));
}

export interface AdvancedMockPaper {
  testId: string;
  paper: number;
  state: "new" | "in_progress" | "submitted";
  attemptId: string | null;
  score: number | null;
  maxScore: number | null;
}
export interface AdvancedMockView {
  n: number;
  papers: AdvancedMockPaper[];
  /** Both papers together, once both are submitted. */
  total: AdvancedTotal | null;
}

/** The pool with the student's "already answered" questions (missions, mocks). `db`: service role. */
export async function advancedPoolFor(studentId: string): Promise<{ pool: AdvancedQuestion[]; seen: Set<string> }> {
  const db = getSupabaseAdminServer();
  const [pool, answered] = await Promise.all([
    mockPool(),
    pageAll<{ question_id: string }>((a, b) =>
      db.from("responses").select("question_id, attempts!inner(student_id)").eq("attempts.student_id", studentId).or("chosen.not.is.null,numeric_answer.not.is.null,chosen_multi.not.is.null").order("question_id").range(a, b),
    ),
  ]);
  return { pool, seen: new Set(answered.map((x) => x.question_id)) };
}

/** The student's own mocks, newest first (read as the student, RLS). */
export async function getAdvancedMocks(studentId: string): Promise<AdvancedMockView[]> {
  const db = await getSupabaseServer();
  const { data: tests } = await db.from("tests").select("id, title").eq("created_for", studentId).eq("exam", "jee-advanced").eq("kind", "mock").order("created_at", { ascending: false }).limit(20);
  const mine = (tests ?? []).flatMap((x) => { const k = parseAdvancedMock(x.title as string); return k ? [{ id: x.id as string, ...k }] : []; });
  if (!mine.length) return [];
  const { data: attempts } = await db.from("attempts").select("id, test_id, submitted_at, result").in("test_id", mine.map((x) => x.id)).order("started_at", { ascending: false });
  return [...new Set(mine.map((x) => x.n))].sort((a, b) => b - a).map((n) => {
    const results: MarkingResult[] = [];
    const papers = mine.filter((x) => x.n === n).sort((a, b) => a.paper - b.paper).map((x): AdvancedMockPaper => {
      const a = (attempts ?? []).find((y) => y.test_id === x.id);
      const result = a?.submitted_at ? (a.result as MarkingResult | null) : null;
      if (result) results.push(result);
      return { testId: x.id, paper: x.paper, state: !a ? "new" : a.submitted_at ? "submitted" : "in_progress", attemptId: (a?.id as string) ?? null, score: result?.total.score ?? null, maxScore: result?.total.maxScore ?? null };
    });
    return { n, papers, total: results.length === 2 ? advancedTotal(results) : null };
  });
}

/** Makes both papers of the next mock. An unfinished mock is used first. Returns the test to open, or an error. */
export async function nextAdvancedMock(studentId: string): Promise<{ ok: true; testId: string } | { ok: false; error: "errBuildLimit" | "errNotEnough" | "errBuildFailed" }> {
  const before = await getAdvancedMocks(studentId);
  const open = before[0]?.papers.find((p) => p.state !== "submitted");
  if (open) return { ok: true, testId: open.testId };
  const db = getSupabaseAdminServer();
  const { count } = await db.from("tests").select("id", { count: "exact", head: true }).eq("created_for", studentId).eq("is_round", false).gte("created_at", new Date(Date.now() - 86_400_000).toISOString());
  if ((count ?? 0) + 2 > MAX_BUILDS_PER_DAY) return { ok: false, error: "errBuildLimit" };
  const { pool, seen } = await advancedPoolFor(studentId);
  const papers = pickAdvancedMock(pool, seen);
  if (!papers) return { ok: false, error: "errNotEnough" };
  const n = (before[0]?.n ?? 0) + 1;
  const { data: made, error } = await db
    .from("tests")
    .insert(papers.map((_, i) => ({ kind: "mock", pattern_id: JEE_ADVANCED_PATTERN.id, title: advancedMockTitle(n, i + 1), created_for: studentId, duration_min: JEE_ADVANCED_MOCK.durationMin, exam: "jee-advanced" })))
    .select("id, title");
  const ids = papers.map((_, i) => made?.find((x) => x.title === advancedMockTitle(n, i + 1))?.id as string | undefined);
  if (error || ids.some((x) => !x)) return { ok: false, error: "errBuildFailed" };
  const { error: e2 } = await db.from("test_questions").insert(papers.flatMap((qs, i) => qs.map((question_id, k) => ({ test_id: ids[i]!, question_id, position: k + 1 }))));
  if (e2) {
    await db.from("tests").delete().in("id", ids as string[]).eq("created_for", studentId);
    return { ok: false, error: "errBuildFailed" };
  }
  return { ok: true, testId: ids[0]! };
}
