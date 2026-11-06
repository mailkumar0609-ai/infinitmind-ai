import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { getSupabaseAdminServer } from "@/lib/supabaseServer";
import { TRACKS, examDate, examYearFor, type StudyStage } from "@/config/tracks";
import { indiaDay, planToGoal, roadmap, suggestTarget, type DayScore, type GoalPlan, type Roadmap } from "@/lib/agents/goalAgent";
import type { PaperPrediction } from "@/lib/agents/predictor";
import { armsFor } from "@/lib/experiments";
import { buildPlan } from "@/lib/agents/blueprint";
import { partQuestions } from "@/lib/agents/predictor";
import { courseFor } from "@/lib/course/server";

/**
 * Server side of the Goal Agent: reads ONE student's target, study hours, exam year and their stored score prediction
 * (prediction_cache, refreshed whenever they open Today), then plans. Service role, always scoped to the student id.
 */
export async function goalFor(
  studentId: string,
  now = new Date(),
  db: SupabaseClient = getSupabaseAdminServer(),
  /** suggest: without a target, plan for suggestTarget() (the full plan page); missions never use it. */
  opts: { suggest?: boolean } = {},
): Promise<GoalPlan & { arms: Record<string, string>; roadmap: (Roadmap & { names: Record<string, string> }) | null; suggested: boolean }> {
  const [{ data: p }, { data: cache }, { data: decided }, { data: chapters }, { data: logged }] = await Promise.all([
    db.from("profiles").select("target_score, daily_study_hours, study_stage, target_year").eq("id", studentId).maybeSingle(),
    db.from("prediction_cache").select("payload").eq("student_id", studentId).maybeSingle(),
    db.from("experiment_state").select("name, winner"),
    db.from("chapters").select("id, name_en"),
    // the daily mission job logs each morning's prediction (goal/plan): the plan's score history
    db
      .from("agent_events")
      .select("created_at, detail")
      .eq("student_id", studentId)
      .eq("agent", "goal")
      .eq("action", "plan")
      .gte("created_at", new Date(now.getTime() - 400 * 86_400_000).toISOString())
      .order("created_at", { ascending: true })
      .limit(500),
  ]);
  const { arms, values } = armsFor(studentId, Object.fromEntries((decided ?? []).map((d) => [d.name as string, d.winner as string | null])));
  const pred = (cache?.payload as PaperPrediction | undefined) ?? null;
  const year = examYearFor(p?.study_stage ?? "class12", p?.target_year ?? null, now);
  const daysToExam = Math.max(0, Math.ceil((examDate(year).getTime() - now.getTime()) / 86_400_000));
  const gains = (pred?.gains ?? []).map((g) => ({ chapterId: g.chapterId, marks: g.marks }));
  const prediction = pred && pred.low !== null && pred.high !== null ? { low: pred.low, high: pred.high, max: pred.maxScore } : null;
  const own = (p?.target_score as number | null) ?? null;
  const suggested = own === null && !!opts.suggest ? suggestTarget(prediction, daysToExam) : null;
  const plan = planToGoal({
    target: own ?? suggested,
    prediction,
    gains,
    daysToExam,
    dailyHours: (p?.daily_study_hours as number | null) ?? null,
    behindMissionSize: values.behind_mission_size,
    behindMockDays: values.behind_mock_days,
  });
  const byDay = new Map<string, DayScore>();
  for (const e of logged ?? []) {
    const d = e.detail as { projected?: number | null; target?: number | null } | null;
    if (typeof d?.projected === "number" && typeof d?.target === "number") byDay.set(indiaDay(new Date(e.created_at as string)), { date: indiaDay(new Date(e.created_at as string)), projected: d.projected, target: d.target });
  }
  const rm = roadmap(plan, gains, now, examDate(year), [...byDay.values()], TRACKS[(p?.study_stage as StudyStage | null) ?? "class12"]?.revisionDays);
  const names = Object.fromEntries((chapters ?? []).map((c) => [c.id as string, c.name_en as string]));
  return { ...plan, arms, roadmap: rm && { ...rm, names }, suggested: suggested !== null };
}

import { analyseMocks, type MockRule } from "@/lib/agents/mockAnalyst";
import { reviewWeek, type WeeklyReview, type WeekStats } from "@/lib/agents/weeklyReview";
import { addDays, indiaDate, weekStart } from "@/lib/agents/studyAgent";
import type { MarkingResult } from "@/lib/types";
import type { CoachReport } from "@/lib/agents/coach";

/** A full NEET paper or the Biology half; shorter mock parts are not judged as an exam. */
const FULL_MOCK_QUESTIONS = 85;

/** Mock Analyst rules from the student's last 3 full mocks. */
export async function mockRulesFor(studentId: string, db: SupabaseClient = getSupabaseAdminServer()): Promise<MockRule[]> {
  const { data } = await db
    .from("attempts")
    .select("result, tests!inner(kind)")
    .eq("student_id", studentId)
    .eq("tests.kind", "mock")
    .not("result", "is", null)
    .order("submitted_at", { ascending: false })
    .limit(6);
  const mocks = (data ?? []).map((a) => a.result as MarkingResult).filter((r) => r.questions.length >= FULL_MOCK_QUESTIONS).slice(0, 3);
  return analyseMocks(mocks);
}

/** Weekly Review: this India week (Monday to now) against the week before. */
export async function weeklyReviewFor(studentId: string, now = new Date(), db: SupabaseClient = getSupabaseAdminServer()): Promise<WeeklyReview> {
  const start = weekStart(now);
  const prevStart = addDays(start, -7);
  const iso = (d: string) => new Date(`${d}T00:00:00+05:30`).toISOString();
  const [missions, attempts, snap, cache] = await Promise.all([
    db.from("daily_missions").select("mission_date, status").eq("student_id", studentId).gte("mission_date", prevStart),
    db.from("attempts").select("submitted_at, result, coach_report").eq("student_id", studentId).not("result", "is", null).gte("submitted_at", iso(prevStart)),
    db.from("agent_events").select("detail").eq("student_id", studentId).eq("agent", "goal").eq("action", "week_snapshot").lt("created_at", iso(start)).order("created_at", { ascending: false }).limit(1).maybeSingle(),
    db.from("prediction_cache").select("payload").eq("student_id", studentId).maybeSingle(),
  ]);
  const stats = (from: string, to: string | null): WeekStats => {
    const inWeek = (d: string) => d >= from && (to === null || d < to);
    const done = (missions.data ?? []).filter((m) => m.status === "done" && inWeek(m.mission_date as string)).length;
    let questions = 0;
    let correct = 0;
    for (const a of attempts.data ?? []) {
      if (!inWeek(indiaDate(new Date(a.submitted_at as string)))) continue;
      const t = (a.result as MarkingResult).total;
      questions += t.correct + t.wrong;
      correct += t.correct;
    }
    return { missionsDone: done, questions, correct };
  };
  const thisWeek = stats(start, null);
  const lastWeek = stats(prevStart, start);
  const changes = (attempts.data ?? [])
    .filter((a) => indiaDate(new Date(a.submitted_at as string)) >= start)
    .flatMap((a) => (a.coach_report as CoachReport | null)?.conceptChanges ?? []);
  // First and last value per concept this week.
  const span = new Map<string, { before: number; after: number }>();
  for (const c of changes) {
    const s = span.get(c.conceptId);
    span.set(c.conceptId, { before: s ? s.before : c.before, after: c.after });
  }
  const { data: names } = span.size
    ? await db.from("concepts").select("id, name_en").in("id", [...span.keys()])
    : { data: [] as { id: string; name_en: string }[] };
  const nameOf = new Map((names ?? []).map((n) => [n.id as string, n.name_en as string]));
  const pred = (cache.data?.payload as PaperPrediction | undefined) ?? null;
  const projectedNow = pred && pred.low !== null && pred.high !== null ? Math.round((pred.low + pred.high) / 2) : null;
  const goal = await goalFor(studentId, now, db).catch(() => null);
  return reviewWeek({
    thisWeek,
    lastWeek: lastWeek.missionsDone || lastWeek.questions ? lastWeek : null,
    projectedNow,
    projectedLastWeek: (snap.data?.detail as { projected?: number } | null)?.projected ?? null,
    changes: [...span].map(([id, v]) => ({ name: nameOf.get(id) ?? id, ...v })),
    focusNext: goal?.focusSubject ?? null,
  });
}

/** Sunday job: save each student's predicted score, so next week's review can show the change. */
export async function snapshotPredictions(db: SupabaseClient = getSupabaseAdminServer()): Promise<{ saved: number }> {
  const { data } = await db.from("prediction_cache").select("student_id, payload").limit(5000);
  const rows = (data ?? [])
    .map((r) => {
      const p = r.payload as PaperPrediction;
      return p && p.low !== null && p.high !== null
        ? { student_id: r.student_id as string, agent: "goal", action: "week_snapshot", detail: { projected: Math.round((p.low + p.high) / 2), week: weekStart() } }
        : null;
    })
    .filter((r): r is NonNullable<typeof r> => r !== null);
  if (rows.length) await db.from("agent_events").insert(rows);
  return { saved: rows.length };
}

import { chapterStates, learningPath, type PathStep } from "@/lib/agents/teacher";

/** Teaching Engine path for the chapter costing this student the most marks (else their weakest practised chapter). */
export async function learningPathFor(studentId: string, db: SupabaseClient = getSupabaseAdminServer()): Promise<{ target: string; root: string | null; steps: (PathStep & { name: string })[] } | null> {
  const since = new Date(Date.now() - 60 * 86_400_000).toISOString();
  const [{ data: attempts }, { data: chapters }, { data: cache }] = await Promise.all([
    db.from("attempts").select("result").eq("student_id", studentId).not("result", "is", null).gte("submitted_at", since).limit(200),
    db.from("chapters").select("id, name_en"),
    db.from("prediction_cache").select("payload").eq("student_id", studentId).maybeSingle(),
  ]);
  // Chapter strength = share right of the student's own answers (last 60 days), the same figure as "Your weakest chapters".
  const states = chapterStates(
    (attempts ?? []).flatMap((a) =>
      ((a.result as MarkingResult).questions ?? [])
        .filter((q) => q.chapterId && (q.outcome === "correct" || q.outcome === "wrong"))
        .map((q) => ({ chapterId: q.chapterId!, mastery: q.outcome === "correct" ? 1 : 0, attempts: 1 })),
    ),
  );
  const gains = ((cache?.payload as PaperPrediction | undefined)?.gains ?? []).filter((g) => g.marks > 0);
  const weakest = [...states].filter(([, s]) => s.attempts >= 3).sort((a, b) => a[1].mastery - b[1].mastery)[0]?.[0];
  const target = gains[0]?.chapterId ?? weakest;
  if (!target) return null;
  const name = new Map((chapters ?? []).map((c) => [c.id as string, c.name_en as string]));
  const lp = learningPath(target, states);
  return { target, root: lp.root, steps: lp.steps.map((s) => ({ ...s, name: name.get(s.chapterId) ?? s.chapterId })) };
}

/** For the "Your plan" getting-started card: has the student ever finished a daily mission / a mock? */
export async function startStatus(studentId: string, db: SupabaseClient = getSupabaseAdminServer()): Promise<{ missionDone: boolean; mockDone: boolean }> {
  const [m, k] = await Promise.all([
    db.from("daily_missions").select("id", { count: "exact", head: true }).eq("student_id", studentId).eq("status", "done"),
    db.from("attempts").select("id, tests!inner(kind)", { count: "exact", head: true }).eq("student_id", studentId).eq("tests.kind", "mock").not("result", "is", null),
  ]);
  return { missionDone: (m.count ?? 0) > 0, mockDone: (k.count ?? 0) > 0 };
}

/**
 * The full plan's current focus for the daily mission job (service role): builds the same plan as /plan/goal from the
 * stored prediction, the Goal Agent's plan and the course, and returns the chapters of the current block.
 */
export async function planFocusFor(
  studentId: string,
  goal: Awaited<ReturnType<typeof goalFor>> | null,
  db: SupabaseClient = getSupabaseAdminServer(),
): Promise<{ learn: string[]; fix: string[] } | null> {
  const [{ data: p }, { data: cache }] = await Promise.all([
    db.from("profiles").select("study_stage, target_year, daily_study_hours, created_at").eq("id", studentId).maybeSingle(),
    db.from("prediction_cache").select("payload").eq("student_id", studentId).maybeSingle(),
  ]);
  if (!p) return null;
  // no stage chosen yet → planned as Class 12 (the page says so, with a link to change it)
  const stage = ((p.study_stage as StudyStage | null) ?? "class12") as StudyStage;
  // no target → the same suggested target the plan page uses, so the page and the mission pick the same chapters
  if (!goal || goal.target === null) goal = await goalFor(studentId, new Date(), db, { suggest: true }).catch(() => goal);
  const profile = { studyStage: stage, targetYear: (p.target_year as number | null) ?? null, dailyStudyHours: (p.daily_study_hours as number | null) ?? null };
  const course = await courseFor(db, profile, (p.created_at as string | null) ?? null, "en");
  const now = new Date();
  const exam = course?.examDate ?? indiaDay(examDate(examYearFor(stage, profile.targetYear, now)));
  const { focusNow } = buildPlan({ stage, today: indiaDay(now), exam, goal, prediction: (cache?.payload as PaperPrediction | undefined) ?? null, course, questionsOf: partQuestions });
  return focusNow;
}
