import "server-only";
import { cacheLife } from "next/cache";
import { activeModels, modelsFor } from "@/lib/models";
import type { SupabaseClient } from "@supabase/supabase-js";
import { getSupabaseAdminServer, getSupabaseServer } from "@/lib/supabaseServer";
import { getExamPool } from "@/lib/tests/builder";
import { GROUPS, JEE_MAIN_PATTERN, NEET_UG_PATTERN, groupOf, totalQuestions, type ExamId, type SubjectGroup } from "@/config/neetPattern";
import { pickQuestions, type PoolQuestion } from "@/lib/agents/testBuilder";
import { addDays, weekStart } from "@/lib/agents/studyAgent";
import { chapterWeightsFromForecast, predictPaper, type PaperPrediction } from "@/lib/agents/predictor";
import type { MarkingResult } from "@/lib/types";
import { loadShared, logEvent, type Shared } from "./missions";
import { getSessionUser } from "@/lib/auth/dal";
import { recordAdvancedWeekly } from "@/lib/jee/advancedWeeklyServer";
import { predictionIsFresh } from "@/lib/agents/predictionFreshness";

/**
 * Weekly all-India mock: one shared full NEET paper (NEET_UG_PATTERN: 45 Physics + 45 Chemistry + 45 Botany +
 * 45 Zoology, 180 minutes) per India week (Monday–Sunday). Built by the server
 * from approved, non-disputed questions, preferring questions not used in the last RECENT_WEEKS mocks.
 * Only a student's first attempt submitted inside the week counts for rank.
 */
const RECENT_WEEKS = 6;
/** Older Biology concept models, used only while the active one has no rows yet. */
const OLD_BIOLOGY_MODELS = ["s7-recency-v3", "s7-recency-v2", "s7-recency-v1"];
const IST_OFFSET_MS = 5.5 * 3_600_000;

const istMidnight = (date: string) => new Date(Date.parse(`${date}T00:00:00Z`) - IST_OFFSET_MS);

export async function ensureWeeklyMock(db: SupabaseClient = getSupabaseAdminServer(), shared?: Shared, exam: ExamId = "neet"): Promise<{ id: string; testId: string }> {
  const week = weekStart();
  const { data: existing } = await db.from("weekly_mocks").select("id, test_id").eq("week_start", week).eq("exam", exam).maybeSingle();
  if (existing) return { id: existing.id, testId: existing.test_id };

  const jee = exam === "jee-main";
  const pattern = jee ? JEE_MAIN_PATTERN : NEET_UG_PATTERN;
  const { data: recent } = await db.from("weekly_mocks").select("test_id").eq("exam", exam).order("week_start", { ascending: false }).limit(RECENT_WEEKS);
  const used = new Set<string>();
  for (const r of recent ?? []) {
    const { data: tq } = await db.from("test_questions").select("question_id").eq("test_id", r.test_id);
    for (const q of tq ?? []) used.add(q.question_id as string);
  }
  const s = jee ? null : (shared ?? (await loadShared(db)));
  const pool: PoolQuestion[] = !s ? (await getExamPool(exam, null)).map((q) => ({ ...q, seen: used.has(q.id) })) : s.pool.map((q) => ({
    id: q.id,
    subject: q.subject,
    chapterId: q.chapterId,
    chapterOrder: s.chapterOrder.get(q.chapterId) ?? 0,
    qNo: q.qNo,
    diagram: q.diagram,
    seen: used.has(q.id), // "seen" by the whole cohort recently: used only if fresh ones run out
  }));
  const ids = pickQuestions(pool, { kind: "mock", sections: pattern.sections }).ids;
  const duration = Math.max(1, Math.round((pattern.durationMin * ids.length) / totalQuestions(pattern)));
  const label = new Date(`${week}T00:00:00Z`).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
  const { data: test, error } = await db
    .from("tests")
    .insert({ kind: "mock", pattern_id: pattern.id, title: `All-India ${jee ? "JEE Main" : "NEET"} Mock · week of ${label}`, created_for: null, duration_min: duration, exam })
    .select("id")
    .single();
  if (error || !test) throw new Error("could not create the weekly mock");
  const { error: e2 } = await db.from("test_questions").insert(ids.map((question_id, i) => ({ test_id: test.id, question_id, position: i + 1 })));
  if (e2) {
    await db.from("tests").delete().eq("id", test.id);
    throw new Error("could not add questions to the weekly mock");
  }
  const { data: mock, error: e3 } = await db
    .from("weekly_mocks")
    .insert({ week_start: week, exam, test_id: test.id, opens_at: istMidnight(week).toISOString(), closes_at: istMidnight(addDays(week, 7)).toISOString() })
    .select("id, test_id")
    .single();
  if (e3 || !mock) {
    // Another request created this week's mock first: keep theirs.
    await db.from("tests").delete().eq("id", test.id);
    const { data: again } = await db.from("weekly_mocks").select("id, test_id").eq("week_start", week).eq("exam", exam).single();
    return { id: again!.id, testId: again!.test_id };
  }
  await logEvent(db, null, "mock", "weekly_mock_created", { week, exam, questions: ids.length });
  return { id: mock.id, testId: mock.test_id };
}

/** After marking: the student's first attempt submitted inside the week counts for rank. */
export async function recordMockResult(db: SupabaseClient, studentId: string, attemptId: string, testId: string, result: MarkingResult, submittedAt: string) {
  const { data: mock } = await db.from("weekly_mocks").select("id, opens_at, closes_at, test_id, test2_id").or(`test_id.eq.${testId},test2_id.eq.${testId}`).maybeSingle();
  if (!mock) return;
  if (mock.test2_id) return recordAdvancedWeekly(db, studentId, mock);
  const t = Date.parse(submittedAt);
  if (t < Date.parse(mock.opens_at) || t > Date.parse(mock.closes_at)) return;
  await db
    .from("mock_results")
    .upsert(
      { mock_id: mock.id, student_id: studentId, attempt_id: attemptId, score: result.total.score, max_score: result.total.maxScore, submitted_at: submittedAt },
      { onConflict: "mock_id,student_id", ignoreDuplicates: true },
    );
}

export interface MockView {
  mockId: string;
  testId: string;
  title: string;
  closesAt: string;
  state: "new" | "in_progress" | "submitted";
  attemptId: string | null;
  rank: { score: number; maxScore: number; rank: number; participants: number; percentile: number } | null;
  histogram: { from: number; to: number; students: number }[];
  past: { title: string; rank: number | null; participants: number | null; score: number | null; maxScore: number | null; attemptId: string | null }[];
}

export async function getMockView(exam: ExamId = "neet"): Promise<MockView> {
  const current = await ensureWeeklyMock(undefined, undefined, exam);
  const supabase = await getSupabaseServer();
  const [{ data: mocks }, { data: attempts }] = await Promise.all([
    supabase.from("weekly_mocks").select("id, test_id, closes_at, week_start, tests(title)").eq("exam", exam).order("week_start", { ascending: false }).limit(6),
    supabase.from("attempts").select("id, test_id, submitted_at").order("started_at", { ascending: true }),
  ]);
  const firstAttempt = new Map<string, { id: string; submitted_at: string | null }>();
  for (const a of attempts ?? []) if (!firstAttempt.has(a.test_id)) firstAttempt.set(a.test_id, a);
  const rankOf = async (mockId: string) => {
    const { data } = await supabase.rpc("my_mock_rank", { p_mock: mockId });
    const r = (data ?? [])[0] as { score: number; max_score: number; rank: number; participants: number; percentile: number } | undefined;
    return r ? { score: r.score, maxScore: r.max_score, rank: r.rank, participants: r.participants, percentile: r.percentile } : null;
  };
  const cur = (mocks ?? []).find((m) => m.id === current.id)!;
  const open = (attempts ?? []).find((a) => a.test_id === current.testId && !a.submitted_at);
  const first = firstAttempt.get(current.testId);
  const rank = await rankOf(current.id);
  const { data: hist } = await supabase.rpc("mock_histogram", { p_mock: current.id });
  const past = [];
  for (const m of (mocks ?? []).filter((x) => x.id !== current.id).slice(0, 5)) {
    const r = await rankOf(m.id);
    past.push({
      title: (m.tests as unknown as { title: string }).title,
      rank: r?.rank ?? null,
      participants: r?.participants ?? null,
      score: r?.score ?? null,
      maxScore: r?.maxScore ?? null,
      attemptId: firstAttempt.get(m.test_id)?.id ?? null,
    });
  }
  return {
    mockId: current.id,
    testId: current.testId,
    title: (cur?.tests as unknown as { title: string } | undefined)?.title ?? "All-India NEET Mock",
    closesAt: cur?.closes_at ?? "",
    state: open ? "in_progress" : first?.submitted_at ? "submitted" : "new",
    attemptId: open?.id ?? first?.id ?? null,
    rank,
    histogram: ((hist ?? []) as { bucket_from: number; bucket_to: number; students: number }[]).map((h) => ({ from: h.bucket_from, to: h.bucket_to, students: h.students })),
    past,
  };
}

/**
 * Forecasts, concepts and chapters are the same for every student (the models are rebuilt weekly): cached for
 * minutes, so a Today load reads only the student's own results.
 */
async function predictionCatalogue(targetYear: number, versions: string[]) {
  "use cache";
  cacheLife("minutes");
  const db = getSupabaseAdminServer();
  const [{ data: forecasts }, { data: concepts }, { data: chapters }] = await Promise.all([
    db
      .from("forecasts")
      .select("model_version, concept_id, expected_questions")
      .eq("target_year", targetYear)
      .in("model_version", versions)
      .limit(5000),
    db.from("concepts").select("id, chapter_id").eq("in_current_syllabus", true),
    db.from("chapters").select("id, name_en, subject_id, in_current_syllabus"),
  ]);
  return { forecasts: forecasts ?? [], concepts: concepts ?? [], chapters: chapters ?? [] };
}

/** The signed-in student's predicted NEET score, in total and per subject (reads AS the student). */
export async function getPrediction(): Promise<PaperPrediction & { chapterNames: Map<string, string> }> {
  const supabase = await getSupabaseServer();
  const user = await getSessionUser();
  const models = modelsFor(await activeModels(supabase), "concept");
  const versions = [...new Set([...models.map((m) => m.model), ...OLD_BIOLOGY_MODELS])];
  const [latest, catalogue, stored] = await Promise.all([
    supabase.from("attempts").select("submitted_at").not("submitted_at", "is", null).order("submitted_at", { ascending: false }).limit(1).maybeSingle(),
    predictionCatalogue(models[0].targetYear, versions),
    user
      ? getSupabaseAdminServer()
          .from("prediction_cache")
          .select("computed_at, latest_attempt_at, payload")
          .eq("student_id", user.id)
          .maybeSingle()
          .then((r) => r.data)
      : Promise.resolve(null),
  ]);
  const latestAt = (latest.data?.submitted_at as string | undefined) ?? null;
  const chapterNames = new Map((catalogue.chapters ?? []).map((c) => [c.id as string, c.name_en as string]));

  // Reuse the stored prediction while the student has submitted nothing new (predictionIsFresh, see the rule's tests).
  // a cached payload from before per-chapter data (2026-11-06) is recomputed once
  if (user && Array.isArray((stored?.payload as PaperPrediction | undefined)?.chapters) && predictionIsFresh(stored ? { computedAt: stored.computed_at as string, latestAttemptAt: (stored.latest_attempt_at as string | null) ?? null } : null, latestAt, Date.now())) {
    return { ...(stored!.payload as PaperPrediction), chapterNames };
  }

  const since = new Date(Date.now() - 60 * 86_400_000).toISOString();
  const { data: attempts } = await supabase.from("attempts").select("result").not("result", "is", null).gte("submitted_at", since);
  const { forecasts, concepts, chapters } = catalogue;
  const has = (m: string) => (forecasts ?? []).some((f) => f.model_version === m);
  const live = new Set((chapters ?? []).filter((c) => c.in_current_syllabus).map((c) => c.id as string));
  const groupOfChapter = new Map((chapters ?? []).map((c) => [c.id as string, groupOf(c.subject_id)]));
  const chapterOf = new Map((concepts ?? []).filter((c) => live.has(c.chapter_id as string)).map((c) => [c.id as string, c.chapter_id as string]));
  const weights = {} as Record<SubjectGroup, Map<string, number>>;
  for (const group of GROUPS) {
    const active = models.find((m) => m.group === group)!.model;
    // Biology falls back to older concept models while a new one has no rows yet.
    const model = [active, ...(group === "biology" ? OLD_BIOLOGY_MODELS : [])].find(has);
    const all = chapterWeightsFromForecast(
      (forecasts ?? []).filter((f) => f.model_version === model).map((f) => ({ conceptId: f.concept_id as string, expectedQuestions: Number(f.expected_questions) })),
      chapterOf,
    );
    weights[group] = new Map([...all].filter(([ch]) => groupOfChapter.get(ch) === group));
  }
  const p = predictPaper((attempts ?? []).map((a) => a.result as MarkingResult), weights);
  if (user) {
    await getSupabaseAdminServer()
      .from("prediction_cache")
      .upsert({ student_id: user.id, computed_at: new Date().toISOString(), latest_attempt_at: latestAt, payload: p });
  }
  return { ...p, chapterNames };
}
