import "server-only";
import { cacheLife } from "next/cache";
import { ANSWER_GRACE_SEC, CHAPTER_TEST_PATTERN, type ExamId, type JeeGoal } from "@/config/neetPattern";
import { JOURNEY_NEWEST_ADVANCED, JOURNEY_NEWEST_YEAR, MAX_ROUNDS_PER_DAY, MIN_ROUND, ROUND_MINUTES, roundBank, type JourneyLevel } from "@/config/journey";
import { jeeNote } from "@/content/jee";
import { markTest } from "@/lib/agents/marker";
import { pageAll } from "@/lib/db/pageAll";
import type { Lang } from "@/lib/i18n";
import { bestStars, isOpen, nextChapter, nextLevel, pickRound, type JourneyQuestion, type Stars } from "@/lib/journey";
import { deadlineOf } from "@/lib/player";
import { passagesToShow, toMarkingInput, type KeyRow, type ResponseRow } from "@/lib/report";
import { jeeSolution } from "@/lib/jee/solutions";
import { getSupabaseAdminServer, getSupabaseServer } from "@/lib/supabaseServer";
import { getAdvancedCounts, getBuilderChapters, type ChapterOption } from "@/lib/tests/builder";
import { finishAttempt } from "@/lib/tests/data";
import type { QuestionResult } from "@/lib/types";

/** Chapter journey: rounds are ordinary tests (tests.journey_*), marked by the Marker. Stars come from marked attempts. */

export interface JourneyState {
  chapters: ChapterOption[];
  stars: Map<string, Stars>;
  lastPlayed: string | null;
}

interface RoundRow {
  submitted_at: string;
  total: { correct: number; wrong: number; unattempted: number } | null;
  tests: { journey_chapter: string; journey_level: number; exam: string };
}

/** The student's own rounds (RLS) and the chapters of their exam that have enough questions. */
export async function getJourney(studentId: string, lang: Lang, exam: ExamId): Promise<JourneyState> {
  const db = await getSupabaseServer();
  const [chapters, advanced, rows] = await Promise.all([
    getBuilderChapters(lang, exam),
    exam === "jee-main" ? getAdvancedCounts() : ({} as Record<string, number>),
    pageAll<RoundRow>((from, to) =>
      db
        .from("attempts")
        .select("submitted_at, total:result->total, tests!inner(journey_chapter, journey_level, exam)")
        .eq("student_id", studentId)
        .not("tests.journey_level", "is", null)
        .not("result", "is", null)
        .order("submitted_at", { ascending: false })
        .range(from, to) as never,
    ),
  ]);
  const withAll = chapters.map((c) => ({ ...c, available: c.available + (advanced[c.id] ?? 0) })).filter((c) => c.available >= 2 * MIN_ROUND);
  const mine = new Set(withAll.map((c) => c.id));
  const rounds = rows.filter((r) => r.total && mine.has(r.tests.journey_chapter));
  return {
    chapters: withAll,
    stars: bestStars(rounds.map((r) => ({ chapterId: r.tests.journey_chapter, level: r.tests.journey_level, right: r.total!.correct, questions: r.total!.correct + r.total!.wrong + r.total!.unattempted }))),
    lastPlayed: rounds[0]?.tests.journey_chapter ?? null,
  };
}

/** Where to read the main points of a chapter; null when there is no such page. */
export function learnHref(exam: ExamId, chapterId: string): string | null {
  if (exam === "neet") return /-ch\d+$/.test(chapterId) ? `/ncert/sheet/${chapterId}` : null;
  return jeeNote(chapterId) ? `/notes/${chapterId}` : null;
}

export interface NextStep {
  chapter: ChapterOption;
  level: JourneyLevel;
}

export function nextStep(j: JourneyState, weak: string[]): NextStep | null {
  const id = nextChapter(j.chapters, j.stars, j.lastPlayed, weak);
  const chapter = j.chapters.find((c) => c.id === id);
  return chapter ? { chapter, level: nextLevel(j.stars.get(chapter.id)) ?? 1 } : null;
}

/** Questions of a chapter a round may use: approved, a usable key, not a dropped question, not from the papers kept for mocks. */
async function cachedPool(chapterId: string, exam: ExamId | "jee-advanced"): Promise<JourneyQuestion[]> {
  "use cache";
  cacheLife("minutes");
  const { data, error } = await getSupabaseAdminServer()
    .from("questions")
    .select("id, style, answer, answer_numeric, answer_multi")
    .eq("exam", exam)
    .eq("chapter_id", chapterId)
    .eq("status", "approved")
    .neq("key_status", "disputed")
    .or("answer.not.is.null,answer_numeric.not.is.null,answer_multi.not.is.null")
    .order("id");
  if (error) throw new Error("Could not load the chapter's questions");
  const newest = exam === "jee-advanced" ? JOURNEY_NEWEST_ADVANCED : JOURNEY_NEWEST_YEAR[exam];
  const all = (data ?? []).filter((q) => q.answer !== "BONUS");
  const older = all.filter((q) => !/^\d{4}_/.test(q.id as string) || Number((q.id as string).slice(0, 4)) <= newest);
  return (older.length >= 3 * MIN_ROUND ? older : all).map((q) => ({ id: q.id as string, style: (q.style as string) ?? "other", numeric: q.answer_numeric !== null }));
}

export type StartOutcome = { ok: true; attemptId: string } | { ok: false; error: "errNotEnough" | "errBuildLimit" | "errBuildFailed" };

/** Open the student's unfinished round of this level, or make a new one with fresh questions. */
export async function startRound(student: { id: string; exam: ExamId; goal: JeeGoal; lang: Lang }, chapterId: string, level: JourneyLevel): Promise<StartOutcome> {
  const db = await getSupabaseServer();
  const j = await getJourney(student.id, student.lang, student.exam);
  const chapter = j.chapters.find((c) => c.id === chapterId);
  if (!chapter || !isOpen(j.stars.get(chapterId), level)) return { ok: false, error: "errNotEnough" };

  const { data: open } = await db
    .from("attempts")
    .select("id, started_at, tests!inner(journey_chapter, journey_level, duration_min)")
    .eq("student_id", student.id)
    .eq("tests.journey_chapter", chapterId)
    .eq("tests.journey_level", level)
    .is("submitted_at", null);
  for (const a of open ?? []) {
    const end = Date.parse(deadlineOf(a.started_at as string, (a.tests as unknown as { duration_min: number }).duration_min));
    if (Date.now() < end - 5 * 60_000) return { ok: true, attemptId: a.id as string };
    if (Date.now() > end + ANSWER_GRACE_SEC * 1000) await finishAttempt(a.id as string, student.id);
  }

  const admin = getSupabaseAdminServer();
  const since = new Date(Date.now() - 24 * 3600 * 1000).toISOString();
  const { count } = await admin.from("tests").select("id", { count: "exact", head: true }).eq("created_for", student.id).not("journey_level", "is", null).gte("created_at", since);
  if ((count ?? 0) >= MAX_ROUNDS_PER_DAY) return { ok: false, error: "errBuildLimit" };

  const jee = student.exam === "jee-main";
  const [main, advanced] = await Promise.all([cachedPool(chapterId, student.exam), jee ? cachedPool(chapterId, "jee-advanced") : []]);
  const bank = roundBank(student.exam, student.goal, level, { main: main.length, advanced: advanced.length });
  const pool = bank === "jee-advanced" ? advanced : main;
  const seen = new Set<string>();
  if (pool.length) {
    const { data } = await admin.from("responses").select("question_id, attempts!inner(student_id)").eq("attempts.student_id", student.id).in("question_id", pool.map((q) => q.id));
    for (const r of data ?? []) seen.add(r.question_id as string);
  }
  const ids = pickRound(pool, level, seen, `${student.id}:${Date.now()}`);
  if (ids.length < MIN_ROUND) return { ok: false, error: "errNotEnough" };

  const { data: test, error } = await admin
    .from("tests")
    .insert({ kind: "chapter", pattern_id: CHAPTER_TEST_PATTERN.id, title: `${chapter.name} · ${level === 4 ? "Boss round" : `Level ${level}`}`, created_for: student.id, duration_min: ROUND_MINUTES, exam: bank, journey_chapter: chapterId, journey_level: level })
    .select("id")
    .single();
  if (error || !test) return { ok: false, error: "errBuildFailed" };
  const { error: e2 } = await admin.from("test_questions").insert(ids.map((question_id, i) => ({ test_id: test.id, question_id, position: i + 1 })));
  // the attempt is made as the student, so the database checks parental consent again
  const { data: attempt, error: e3 } = e2 ? { data: null, error: e2 } : await db.from("attempts").insert({ test_id: test.id, student_id: student.id }).select("id").single();
  if (e3 || !attempt) {
    await admin.from("tests").delete().eq("id", test.id).eq("created_for", student.id);
    return { ok: false, error: "errBuildFailed" };
  }
  return { ok: true, attemptId: attempt.id as string };
}

/** Journey step of one of the student's own attempts (RLS); null for an ordinary test. */
export async function roundOf(attemptId: string): Promise<{ chapterId: string; level: JourneyLevel; testId: string; submitted: boolean } | null> {
  const db = await getSupabaseServer();
  const { data } = await db.from("attempts").select("test_id, submitted_at, tests!inner(journey_chapter, journey_level)").eq("id", attemptId).maybeSingle();
  const x = data?.tests as unknown as { journey_chapter: string | null; journey_level: number | null } | undefined;
  return data && x?.journey_chapter && x.journey_level ? { chapterId: x.journey_chapter, level: x.journey_level as JourneyLevel, testId: data.test_id as string, submitted: data.submitted_at !== null } : null;
}

/** Marks the answers given so far in an open round with the same Marker as every test. Only answered questions are returned. */
export async function checkAnswers(testId: string, rows: ResponseRow[]): Promise<Map<string, QuestionResult>> {
  if (rows.length === 0) return new Map();
  const { data, error } = await getSupabaseAdminServer()
    .from("test_questions")
    .select("questions!inner(id, q_no, subject_id, chapter_id, answer, key_status, answer_numeric, multi_correct, answer_multi, marks_correct, marks_wrong, marks_partial)")
    .eq("test_id", testId)
    .in("question_id", rows.map((r) => r.question_id));
  if (error) throw new Error("Could not check the answer");
  const keys = (data ?? []).map((r) => {
    const q = r.questions as unknown as Record<string, never>;
    return { questionId: q.id, subject: q.subject_id, chapterId: q.chapter_id, answer: q.answer, keyStatus: q.key_status, qNo: q.q_no, answerNumeric: q.answer_numeric, multiCorrect: q.multi_correct, answerMulti: q.answer_multi, marksCorrect: q.marks_correct, marksWrong: q.marks_wrong, marksPartial: q.marks_partial } as KeyRow;
  });
  const { test, responses } = toMarkingInput(testId, CHAPTER_TEST_PATTERN.id, keys, rows);
  return new Map(markTest(test, responses, CHAPTER_TEST_PATTERN).questions.map((q) => [q.questionId, q]));
}

export interface Why {
  /** checked worked solution (may hold maths between $ signs) */
  solution: string | null;
  passage: { heading: string; content: string; chapterId: string } | null;
}

/** What explains the answer: a stored, checked solution, or else the NCERT passage the question is confidently linked to. No AI call. */
export async function whyFor(questionId: string, lang: Lang): Promise<Why> {
  const db = await getSupabaseServer();
  const [{ data: ex }, { data: links }] = await Promise.all([
    db.from("question_explanations").select("lang, body").eq("question_id", questionId).is("withdrawn_at", null),
    db.from("question_chunks").select("rank, score, linked_by, ncert_chunks(heading, content, chapter_id)").eq("question_id", questionId),
  ]);
  const solution = ((ex ?? []).find((x) => x.lang === lang) ?? ex?.[0])?.body ?? jeeSolution(questionId)?.body ?? null;
  const best = passagesToShow(
    (links ?? []).filter((l) => l.ncert_chunks).map((l) => ({ rank: l.rank as number, score: l.score as number | null, linkedBy: l.linked_by as string | null, chunk: l.ncert_chunks as unknown as { heading: string | null; content: string; chapter_id: string } })),
    1,
  )[0]?.chunk;
  return { solution, passage: best ? { heading: best.heading ?? "", content: best.content, chapterId: best.chapter_id } : null };
}
