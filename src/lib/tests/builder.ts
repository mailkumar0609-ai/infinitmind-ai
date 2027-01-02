import "server-only";
import { pageAll } from "@/lib/db/pageAll";
import { cacheLife } from "next/cache";
import type { SupabaseClient } from "@supabase/supabase-js";
import { getSupabaseAdminServer } from "@/lib/supabaseServer";
import { CHAPTER_TEST_PATTERN, EXAM_MINUTES_PER_QUESTION, DIAGNOSTIC_PATTERN, EXAM_SUBJECTS, JEE_MAIN_PATTERN, MOCK_PATTERNS, type ExamId, type MockScope, type SubjectId } from "@/config/neetPattern";
import { pickAdvanced, pickQuestions, wantedBy, type BuildRequest, type PoolQuestion } from "@/lib/agents/testBuilder";
import type { Lang } from "@/lib/i18n";

/**
 * Student-built tests (S11). Uses the service role because the choice depends on answer-key status, which
 * students cannot read; every write is scoped to the student (tests.created_for = student).
 * Only approved questions (all NEET subjects) with a usable key (not disputed) from current-syllabus chapters are used.
 */

export const MAX_BUILDS_PER_DAY = 20;
export const CHAPTER_TEST_SIZES = [10, 15, 20, 30, 45] as const;

export interface ChapterOption {
  id: string;
  subject: SubjectId;
  ncertClass: number;
  name: string;
  available: number;
}


interface ChapterRow {
  id: string;
  subject_id: SubjectId;
  ncert_class: number;
  ncert_chapter_no: number;
  name_en: string;
  name_hi: string | null;
}

/** Syllabus chapters are the same for every student: cached (see migration-free catalogue cache, cacheLife). */
async function cachedChapters(exam: ExamId = "neet"): Promise<ChapterRow[]> {
  "use cache";
  cacheLife("minutes");
  const admin = getSupabaseAdminServer();
  const { data, error } = await admin
    .from("chapters")
    .select("id, subject_id, ncert_class, ncert_chapter_no, name_en, name_hi")
    .in("subject_id", EXAM_SUBJECTS[exam])
    .eq("in_current_syllabus", true)
    .order("ncert_class")
    .order("ncert_chapter_no");
  if (error) throw new Error("Could not load chapters");
  return (data ?? []) as ChapterRow[];
}

async function loadChapters(_admin: SupabaseClient, exam: ExamId = "neet"): Promise<ChapterRow[]> {
  return cachedChapters(exam);
}

 /** Approved, usable past-paper and generated questions: shared by every student, cached (cacheLife "minutes"). */
export async function cachedApprovedQuestions(exam: ExamId = "neet"): Promise<{ id: string; q_no: number | null; subject_id: SubjectId; chapter_id: string; has_diagram: boolean; answer_numeric: string | null }[]> {
  "use cache";
  cacheLife("minutes");
  const admin = getSupabaseAdminServer();
  return pageAll<{ id: string; q_no: number | null; subject_id: SubjectId; chapter_id: string; has_diagram: boolean; answer_numeric: string | null }>((from, to) =>
    admin
      .from("questions")
      .select("id, q_no, subject_id, chapter_id, has_diagram, answer_numeric").eq("exam", exam)
      .eq("status", "approved")
      .in("subject_id", EXAM_SUBJECTS[exam])
      .neq("key_status", "disputed")
      // a usable key: an option letter or BONUS, or a numerical-value key (JEE Main)
      .or("answer.not.is.null,answer_numeric.not.is.null")
      .not("chapter_id", "is", null)
      .order("id")
      .range(from, to),
  );
}

async function loadPool(admin: SupabaseClient, chapters: ChapterRow[], studentId: string | null, exam: ExamId = "neet"): Promise<PoolQuestion[]> {
  const orderOf = new Map(chapters.map((c, i) => [c.id, i]));
  const rows = await cachedApprovedQuestions(exam);
  const seen = new Set<string>();
  if (studentId) {
    const answered = await pageAll<{ question_id: string }>((from, to) =>
      admin
        .from("responses")
        .select("question_id, attempts!inner(student_id)")
        .eq("attempts.student_id", studentId)
        .or("chosen.not.is.null,numeric_answer.not.is.null")
        .order("question_id")
        .range(from, to),
    );
    for (const r of answered) seen.add(r.question_id);
  }
  return rows
    .filter((r) => orderOf.has(r.chapter_id))
    .map((r) => ({
      id: r.id,
      subject: r.subject_id,
      chapterId: r.chapter_id,
      chapterOrder: orderOf.get(r.chapter_id)!,
      qNo: r.q_no,
      seen: seen.has(r.id),
      diagram: r.has_diagram,
      numeric: r.answer_numeric !== null,
    }));
}

/** Every usable question of an exam with the student's "already answered" marks (missions, weekly mocks). */
export async function getExamPool(exam: ExamId, studentId: string | null): Promise<PoolQuestion[]> {
  const admin = getSupabaseAdminServer();
  return loadPool(admin, await loadChapters(admin, exam), studentId, exam);
}

/** Which of these JEE questions (Main or Advanced) can still be asked. */
async function usableJee(admin: SupabaseClient, ids: string[]): Promise<Set<string>> {
  const { data } = await admin.from("questions").select("id").in("id", ids).in("exam", ["jee-main", "jee-advanced"]).eq("status", "approved").neq("key_status", "disputed");
  return new Set((data ?? []).map((q) => q.id as string));
}

export async function getBuilderChapters(lang: Lang, exam: ExamId = "neet"): Promise<ChapterOption[]> {
  const admin = getSupabaseAdminServer();
  const chapters = await loadChapters(admin, exam);
  const pool = await loadPool(admin, chapters, null, exam);
  const count = new Map<string, number>();
  for (const q of pool) count.set(q.chapterId, (count.get(q.chapterId) ?? 0) + 1);
  return chapters.map((c) => ({
    id: c.id,
    subject: c.subject_id,
    ncertClass: c.ncert_class,
    name: (lang === "hi" && c.name_hi) || c.name_en,
    available: count.get(c.id) ?? 0,
  }));
}

export type BuildOutcome =
  | { ok: true; testId: string; shortBy: number }
  | { ok: false; error: "errPickChapter" | "errBuildLimit" | "errNotEnough" | "errBuildFailed" };

function chapterTitle(names: string[], n: number): string {
  const shown = names.slice(0, 2).join(", ");
  const more = names.length > 2 ? ` +${names.length - 2}` : "";
  return `Chapter test · ${shown}${more} (${n} questions)`;
}

/** A mock request for one of the mock patterns (full paper or one subject's part). */
export function mockRequest(scope: MockScope): BuildRequest {
  return { kind: "mock", sections: MOCK_PATTERNS[scope].sections };
}

/** The first-day diagnostic: a few questions per subject. */
export function diagnosticRequest(): BuildRequest {
  return { kind: "mock", sections: DIAGNOSTIC_PATTERN.sections };
}

/** JEE Advanced: two papers of 180 minutes with about 54 questions each. */
const ADVANCED_MINUTES_PER_QUESTION = 180 / 54;

/** Official JEE Advanced questions that can be asked, by chapter, newest paper first. Shared by all students. */
async function cachedAdvanced(): Promise<{ id: string; chapter_id: string }[]> {
  "use cache";
  cacheLife("minutes");
  const admin = getSupabaseAdminServer();
  const rows = await pageAll<{ id: string; chapter_id: string }>((from, to) =>
    admin
      .from("questions")
      .select("id, chapter_id")
      .eq("exam", "jee-advanced")
      .eq("status", "approved")
      .neq("key_status", "disputed")
      .or("answer.not.is.null,answer_numeric.not.is.null,answer_multi.not.is.null")
      .not("chapter_id", "is", null)
      .order("id", { ascending: false })
      .range(from, to),
  );
  return rows;
}

/** How many JEE Advanced questions each chapter has (in papers from `fromYear` on). */
export async function getAdvancedCounts(fromYear = 0): Promise<Record<string, number>> {
  const n: Record<string, number> = {};
  for (const q of await cachedAdvanced()) if (Number(q.id.slice(0, 4)) >= fromYear) n[q.chapter_id] = (n[q.chapter_id] ?? 0) + 1;
  return n;
}

/** A chapter test of official JEE Advanced questions: unseen ones first, newest papers first, chapters in turn. */
export async function createAdvancedTest(studentId: string, chapterIds: string[], count: number, lang: Lang): Promise<BuildOutcome> {
  const admin = getSupabaseAdminServer();
  const pool = (await cachedAdvanced()).filter((q) => chapterIds.includes(q.chapter_id));
  const answered = await pageAll<{ question_id: string }>((from, to) =>
    admin.from("responses").select("question_id, attempts!inner(student_id)").eq("attempts.student_id", studentId).or("chosen.not.is.null,numeric_answer.not.is.null,chosen_multi.not.is.null").order("question_id").range(from, to),
  );
  const ids = pickAdvanced(pool, new Set(answered.map((a) => a.question_id)), count);
  if (ids.length < Math.min(count, 5)) return { ok: false, error: "errNotEnough" };
  const names = new Map((await loadChapters(admin, "jee-main")).map((c) => [c.id, (lang === "hi" && c.name_hi) || c.name_en]));
  const shown = chapterIds.filter((c) => pool.some((q) => q.chapter_id === c)).map((c) => names.get(c) ?? c);
  const out = await createQuestionListTest(studentId, ids, `JEE Advanced · ${shown.slice(0, 2).join(", ")}${shown.length > 2 ? ` +${shown.length - 2}` : ""}`, undefined, "jee-advanced");
  return out.ok ? { ...out, shortBy: count - ids.length } : out;
}

/**
 * A test from a fixed list of questions (mistake revision). Only questions that are still approved and usable are
 * kept, in the order given; same daily build limit as other built tests.
 */
export async function createQuestionListTest(studentId: string, questionIds: string[], title: string, minutesPerQuestion?: number, exam: ExamId | "jee-advanced" = "neet"): Promise<BuildOutcome> {
  const admin = getSupabaseAdminServer();
  const since = new Date(Date.now() - 24 * 3600 * 1000).toISOString();
  const { count } = await admin.from("tests").select("id", { count: "exact", head: true }).eq("created_for", studentId).is("journey_level", null).gte("created_at", since);
  if ((count ?? 0) >= MAX_BUILDS_PER_DAY) return { ok: false, error: "errBuildLimit" };

  const perQuestion = minutesPerQuestion ?? (exam === "jee-advanced" ? ADVANCED_MINUTES_PER_QUESTION : EXAM_MINUTES_PER_QUESTION[exam]);
  const usable = exam !== "neet" ? await usableJee(admin, questionIds) : new Set((await cachedApprovedQuestions()).map((q) => q.id));
  const ids = [...new Set(questionIds)].filter((id) => usable.has(id));
  if (ids.length === 0) return { ok: false, error: "errNotEnough" };

  const { data: test, error } = await admin
    .from("tests")
    .insert({
      kind: "chapter",
      pattern_id: CHAPTER_TEST_PATTERN.id,
      title: `${title} (${ids.length} questions)`,
      created_for: studentId,
      duration_min: Math.max(1, Math.round(ids.length * perQuestion)),
      exam,
    })
    .select("id")
    .single();
  if (error || !test) return { ok: false, error: "errBuildFailed" };
  const { error: e2 } = await admin.from("test_questions").insert(ids.map((question_id, i) => ({ test_id: test.id, question_id, position: i + 1 })));
  if (e2) {
    await admin.from("tests").delete().eq("id", test.id).eq("created_for", studentId);
    return { ok: false, error: "errBuildFailed" };
  }
  return { ok: true, testId: test.id as string, shortBy: questionIds.length - ids.length };
}

export async function createBuiltTest(studentId: string, req: BuildRequest, lang: Lang, scope: MockScope | "diagnostic" = "full", exam: ExamId = "neet"): Promise<BuildOutcome> {
  const admin = getSupabaseAdminServer();

  const since = new Date(Date.now() - 24 * 3600 * 1000).toISOString();
  const { count } = await admin
    .from("tests")
    .select("id", { count: "exact", head: true })
    .eq("created_for", studentId)
    .is("journey_level", null)
    .gte("created_at", since);
  if ((count ?? 0) >= MAX_BUILDS_PER_DAY) return { ok: false, error: "errBuildLimit" };

  const chapters = await loadChapters(admin, exam);
  // JEE Main has one mock: the full 75-question paper.
  if (exam === "jee-main" && req.kind === "mock") req = { kind: "mock", sections: JEE_MAIN_PATTERN.sections };
  if (req.kind === "chapter") {
    const known = new Set(chapters.map((c) => c.id));
    req = { ...req, chapterIds: req.chapterIds.filter((id) => known.has(id)) };
    if (req.chapterIds.length === 0) return { ok: false, error: "errPickChapter" };
  }
  const pool = await loadPool(admin, chapters, studentId, exam);
  const picked = pickQuestions(pool, req);
  const wanted = wantedBy(req);
  // A test with fewer than half the questions asked for is not worth starting.
  if (picked.ids.length === 0 || picked.ids.length < wanted / 2) return { ok: false, error: "errNotEnough" };

  const n = picked.ids.length;
  const names = new Map(chapters.map((c) => [c.id, (lang === "hi" && c.name_hi) || c.name_en]));
  const isMock = req.kind === "mock";
  const mock = exam === "jee-main" ? JEE_MAIN_PATTERN : scope === "diagnostic" ? DIAGNOSTIC_PATTERN : MOCK_PATTERNS[scope];
  const { data: test, error } = await admin
    .from("tests")
    .insert({
      kind: isMock ? "mock" : "chapter",
      pattern_id: isMock ? mock.id : CHAPTER_TEST_PATTERN.id,
      title:
        req.kind === "mock"
          ? `${mock.name} · ${new Date().toISOString().slice(0, 10)} (${n} questions)`
          : chapterTitle(req.chapterIds.map((id) => names.get(id) ?? id), n),
      created_for: studentId,
      duration_min: isMock ? Math.max(1, Math.round((mock.durationMin * n) / wanted)) : Math.max(1, Math.round(n * EXAM_MINUTES_PER_QUESTION[exam])),
      exam,
    })
    .select("id")
    .single();
  if (error || !test) return { ok: false, error: "errBuildFailed" };

  const { error: e2 } = await admin
    .from("test_questions")
    .insert(picked.ids.map((question_id, i) => ({ test_id: test.id, question_id, position: i + 1 })));
  if (e2) {
    await admin.from("tests").delete().eq("id", test.id).eq("created_for", studentId);
    return { ok: false, error: "errBuildFailed" };
  }
  return { ok: true, testId: test.id as string, shortBy: picked.shortBy };
}
