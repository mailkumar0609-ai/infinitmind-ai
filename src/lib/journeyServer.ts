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
import type { RescueKind } from "@/lib/rescue";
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
    .select("id, style, answer, answer_numeric, answer_multi, difficulty")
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
  return (older.length >= 3 * MIN_ROUND ? older : all).map((q) => ({ id: q.id as string, style: (q.style as string) ?? "other", numeric: q.answer_numeric !== null, difficulty: q.difficulty as number | null }));
}

export type StartOutcome = { ok: true; attemptId: string } | { ok: false; error: "errNotEnough" | "errBuildLimit" | "errBuildFailed" };

/** Open the student's unfinished round of this level, or make a new one with fresh questions. */
export async function startRound(student: { id: string; exam: ExamId; goal: JeeGoal; lang: Lang }, chapterId: string, level: JourneyLevel): Promise<StartOutcome> {
  const j = await getJourney(student.id, student.lang, student.exam);
  const chapter = j.chapters.find((c) => c.id === chapterId);
  if (!chapter || !isOpen(j.stars.get(chapterId), level)) return { ok: false, error: "errNotEnough" };

  const open = await openRound(student.id, { journey_chapter: chapterId, journey_level: level });
  if (open) return { ok: true, attemptId: open };

  const admin = getSupabaseAdminServer();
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

  return makeRound(student.id, ids, { title: `${chapter.name} · ${level === 4 ? "Boss round" : `Level ${level}`}`, exam: bank, journey_chapter: chapterId, journey_level: level });
}

type RoundTest = { title: string; exam: string } & ({ journey_chapter: string; journey_level: number } | { rescue: RescueKind });

/** Save a round (an ordinary test) and open it for the student. Daily limit for all kinds of rounds together. */
export async function makeRound(studentId: string, questionIds: string[], test: RoundTest): Promise<StartOutcome> {
  const admin = getSupabaseAdminServer();
  const since = new Date(Date.now() - 24 * 3600 * 1000).toISOString();
  const { count } = await admin.from("tests").select("id", { count: "exact", head: true }).eq("created_for", studentId).eq("is_round", true).gte("created_at", since);
  if ((count ?? 0) >= MAX_ROUNDS_PER_DAY) return { ok: false, error: "errBuildLimit" };
  const { data, error } = await admin.from("tests").insert({ kind: "chapter", pattern_id: CHAPTER_TEST_PATTERN.id, created_for: studentId, duration_min: ROUND_MINUTES, ...test }).select("id").single();
  if (error || !data) return { ok: false, error: "errBuildFailed" };
  const { error: e2 } = await admin.from("test_questions").insert(questionIds.map((question_id, i) => ({ test_id: data.id, question_id, position: i + 1 })));
  // the attempt is made as the student, so the database checks parental consent again
  const db = await getSupabaseServer();
  const { data: attempt, error: e3 } = e2 ? { data: null, error: e2 } : await db.from("attempts").insert({ test_id: data.id, student_id: studentId }).select("id").single();
  if (e3 || !attempt) {
    await admin.from("tests").delete().eq("id", data.id).eq("created_for", studentId);
    return { ok: false, error: "errBuildFailed" };
  }
  return { ok: true, attemptId: attempt.id as string };
}

/** An unfinished round that can still be answered; one whose time is over is closed here. */
export async function openRound(studentId: string, where: { journey_chapter: string; journey_level: number } | { rescue: RescueKind }): Promise<string | null> {
  const db = await getSupabaseServer();
  let q = db.from("attempts").select("id, started_at, tests!inner(duration_min, journey_chapter, journey_level, rescue)").eq("student_id", studentId).is("submitted_at", null);
  for (const [k, v] of Object.entries(where)) q = q.eq(`tests.${k}`, v);
  const { data } = await q;
  for (const a of data ?? []) {
    const end = Date.parse(deadlineOf(a.started_at as string, (a.tests as unknown as { duration_min: number }).duration_min));
    if (Date.now() < end - 5 * 60_000) return a.id as string;
    if (Date.now() > end + ANSWER_GRACE_SEC * 1000) await finishAttempt(a.id as string, studentId);
  }
  return null;
}

export type RoundInfo = { testId: string; submitted: boolean } & ({ kind: "journey"; chapterId: string; level: JourneyLevel } | { kind: "rescue"; rescue: RescueKind });

/** What kind of round one of the student's own attempts is (RLS); null for an ordinary test. */
export async function roundOf(attemptId: string): Promise<RoundInfo | null> {
  const db = await getSupabaseServer();
  const { data } = await db.from("attempts").select("test_id, submitted_at, tests!inner(journey_chapter, journey_level, rescue)").eq("id", attemptId).maybeSingle();
  if (!data) return null;
  const x = data.tests as unknown as { journey_chapter: string | null; journey_level: number | null; rescue: RescueKind | null };
  const base = { testId: data.test_id as string, submitted: data.submitted_at !== null };
  if (x.journey_chapter && x.journey_level) return { ...base, kind: "journey", chapterId: x.journey_chapter, level: x.journey_level as JourneyLevel };
  return x.rescue ? { ...base, kind: "rescue", rescue: x.rescue } : null;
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
  /** how the solution was proved: every step by code, from cited NCERT passages, or AI-written and equal to the official key */
  proof: "code" | "ncert" | "ai";
  passage: { heading: string; content: string; chapterId: string } | null;
}

/** What explains the answer: a stored, checked solution, or else the NCERT passage the question is confidently linked to. No AI call. */
export async function whyFor(questionId: string, lang: Lang): Promise<Why> {
  const db = await getSupabaseServer();
  const [{ data: ex }, { data: links }] = await Promise.all([
    db.from("question_explanations").select("lang, body, checked_by").eq("question_id", questionId).is("withdrawn_at", null),
    db.from("question_chunks").select("rank, score, linked_by, ncert_chunks(heading, content, chapter_id)").eq("question_id", questionId),
  ]);
  const stored = (ex ?? []).find((x) => x.lang === lang) ?? ex?.[0];
  const by = String(stored?.checked_by ?? "");
  const solution = stored?.body ?? jeeSolution(questionId)?.body ?? null;
  const best = passagesToShow(
    (links ?? []).filter((l) => l.ncert_chunks).map((l) => ({ rank: l.rank as number, score: l.score as number | null, linkedBy: l.linked_by as string | null, chunk: l.ncert_chunks as unknown as { heading: string | null; content: string; chapter_id: string } })),
    1,
  )[0]?.chunk;
  return { solution, proof: !stored || by.endsWith("official-key") ? "ai" : by.startsWith("code:") ? "code" : "ncert", passage: best ? { heading: best.heading ?? "", content: best.content, chapterId: best.chapter_id } : null };
}
