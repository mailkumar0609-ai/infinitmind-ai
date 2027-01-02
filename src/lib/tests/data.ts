import "server-only";
import { getSupabaseAdminServer, getSupabaseServer } from "@/lib/supabaseServer";
import { ANSWER_GRACE_SEC, getPattern, optionalGroupOf, type ExamId } from "@/config/neetPattern";
import { markTest } from "@/lib/agents/marker";
import type { CoachReport } from "@/lib/agents/coach";
import { applyCoach } from "./coach";
import { completeMission } from "@/lib/agent/missions";
import { recordMockResult } from "@/lib/agent/weeklyMock";
import { coordinateAfterTest } from "@/lib/agent/coordinatorServer";
import { after } from "next/server";
import { MARKER_VERSION, toLabels,
  toMarkingInput, type KeyRow, type ResponseRow } from "@/lib/report";
import { deadlineOf, isOptionLabel, type PlayerResponse } from "@/lib/player";
import type { MarkingResult, OptionLabel } from "@/lib/types";
import type { SubjectId } from "@/config/neetPattern";

/**
 * Test data for the signed-in student. Reads run AS the student (RLS): answer keys are not even selectable
 * (migration 0005). Only closing + marking an attempt uses the service role, scoped to the student's own attempt.
 */

export type TestState = "new" | "in_progress" | "submitted";

export interface TestListItem {
  testId: string;
  title: string;
  durationMin: number;
  questionCount: number;
  state: TestState;
  attemptId: string | null;
  submittedAt: string | null;
  /** Built by this student (S11), not a shared past paper. */
  mine: boolean;
  createdAt: string;
}

interface AttemptRow {
  id: string;
  test_id: string;
  started_at: string;
  submitted_at: string | null;
}

function isExpired(startedAt: string, durationMin: number, now: Date): boolean {
  return now.getTime() > Date.parse(deadlineOf(startedAt, durationMin)) + ANSWER_GRACE_SEC * 1000;
}

/**
 * Close an attempt (on submit or when time is up) and mark it with the deterministic Marker.
 * Service role: the answer keys are not readable by students. Scoped to the student's own attempt.
 * Idempotent: an attempt that already has a result is left alone; an attempt closed earlier without
 * marks (before S10) gets marked now.
 */
export async function finishAttempt(attemptId: string, studentId: string): Promise<boolean> {
  const admin = getSupabaseAdminServer();
  const { data: a } = await admin
    .from("attempts")
    .select("id, test_id, started_at, submitted_at, result, coach_report, tests(pattern_id, duration_min, exam, journey_level)")
    .eq("id", attemptId)
    .eq("student_id", studentId)
    .maybeSingle();
  if (!a) return false;
  if (a.result) return true;
  const testRow = a.tests as unknown as { pattern_id: string; duration_min: number; exam: string; journey_level: number | null };
  const patternId = testRow.pattern_id;
  const pattern = getPattern(patternId);
  if (!pattern) throw new Error(`Unknown exam pattern "${patternId}" for test ${a.test_id}`);

  const [{ data: keyRows, error: e1 }, { data: respRows, error: e2 }] = await Promise.all([
    admin
      .from("test_questions")
      .select("position, questions(id, q_no, subject_id, chapter_id, answer, key_status, answer_numeric, multi_correct, answer_multi, marks_correct, marks_wrong, marks_partial)")
      .eq("test_id", a.test_id)
      .order("position"),
    admin
      .from("responses")
      .select("question_id, chosen, time_taken_sec, confidence, answered_at, marked_for_review, numeric_answer, chosen_multi")
      .eq("attempt_id", a.id),
  ]);
  if (e1 || e2) throw new Error(`Could not load attempt ${a.id} for marking`);

  const keys: KeyRow[] = ((keyRows ?? []) as unknown as KeyJoin[])
    .filter((r) => r.questions)
    .map((r) => ({
      questionId: r.questions!.id,
      subject: r.questions!.subject_id,
      chapterId: r.questions!.chapter_id,
      answer: r.questions!.answer,
      keyStatus: r.questions!.key_status,
      qNo: r.questions!.q_no,
      answerNumeric: r.questions!.answer_numeric,
      multiCorrect: r.questions!.multi_correct,
      answerMulti: r.questions!.answer_multi,
      marksCorrect: r.questions!.marks_correct,
      marksWrong: r.questions!.marks_wrong,
      marksPartial: r.questions!.marks_partial,
    }));
  const { test, responses } = toMarkingInput(a.test_id, pattern.id, keys, (respRows ?? []) as ResponseRow[]);
  const result = markTest(test, responses, pattern);

  const submittedAt = a.submitted_at ?? new Date().toISOString();
  const { data: saved, error } = await admin
    .from("attempts")
    .update({
      submitted_at: submittedAt,
      score: result.total.score,
      max_score: result.total.maxScore,
      result: { ...result, markerVersion: MARKER_VERSION, markedAt: new Date().toISOString() },
    })
    .eq("id", a.id)
    .eq("student_id", studentId)
    .is("result", null)
    .select("id");
  if (error) throw new Error(`Could not save marks for attempt ${a.id}`);
  if (saved && saved.length > 0) {
    // Only the call that actually saved the marks runs the Coach (so mastery is updated once).
    const deadline = Date.parse(deadlineOf(a.started_at, testRow.duration_min));
    const timedOut = Date.parse(submittedAt) >= deadline - 30_000;
    await applyCoach(admin, { id: a.id, studentId, previousReport: (a.coach_report as CoachReport | null) ?? null }, result, pattern, timedOut);
    try {
      await completeMission(admin, studentId, a.id, a.test_id, result);
    } catch (e) {
      console.error(`[study-agent] attempt ${a.id}:`, (e as Error).message);
    }
    try {
      await recordMockResult(admin, studentId, a.id, a.test_id, result, submittedAt);
    } catch (e) {
      console.error(`[weekly-mock] attempt ${a.id}:`, (e as Error).message);
    }
    if (testRow.exam !== "neet" || testRow.journey_level !== null) return true; // NEET only, and not after every 5-question round
    // AI coordinator: after the response is sent, check for a mock far from the plan (and other events)
    const coordinate = () => coordinateAfterTest(studentId).catch((e) => console.error(`[coordinator] attempt ${a.id}:`, (e as Error).message));
    try {
      after(coordinate);
    } catch {
      void coordinate(); // outside a request (scripts, tests)
    }
  }
  return true;
}

/** Run the Coach for an attempt that was marked before the Coach existed (S14). Service role, own attempt only. */
export async function ensureCoach(attemptId: string, studentId: string): Promise<void> {
  const admin = getSupabaseAdminServer();
  const { data: a } = await admin
    .from("attempts")
    .select("id, result, coach_report, tests(pattern_id)")
    .eq("id", attemptId)
    .eq("student_id", studentId)
    .maybeSingle();
  if (!a?.result || a.coach_report) return;
  const pattern = getPattern((a.tests as unknown as { pattern_id: string }).pattern_id);
  if (!pattern) return;
  await applyCoach(admin, { id: a.id, studentId, previousReport: null }, a.result as MarkingResult, pattern, false);
}

interface KeyJoin {
  position: number;
  questions: {
    id: string;
    q_no: number | null;
    subject_id: SubjectId;
    chapter_id: string | null;
    answer: string | null;
    key_status: string | null;
    answer_numeric: string | null;
    multi_correct: boolean;
    answer_multi: string | null;
    marks_correct: number | null;
    marks_wrong: number | null;
    marks_partial: boolean;
  } | null;
}

export async function listTests(studentId: string, exam: ExamId = "neet"): Promise<TestListItem[]> {
  const supabase = await getSupabaseServer();
  const [{ data: allTests }, { data: attempts }, { data: weekly }] = await Promise.all([
    supabase
      .from("tests")
      .select("id, title, duration_min, created_at, created_for, exam, journey_level, test_questions(count)")
      .order("title", { ascending: false }),
    supabase.from("attempts").select("id, test_id, started_at, submitted_at").order("started_at", { ascending: false }),
    supabase.from("weekly_mocks").select("test_id"),
  ]);
  // Weekly all-India mocks have their own page (/mock); daily missions live on /today.
  const weeklyIds = new Set((weekly ?? []).map((w) => w.test_id as string));
  const tests = (allTests ?? []).filter((t) => !weeklyIds.has(t.id as string) && t.journey_level === null && (t.exam === exam || (exam === "jee-main" && t.exam === "jee-advanced")));
  // Time limits of ALL visible tests (including weekly mocks), so open attempts are only closed when really expired.
  const durations = new Map((allTests ?? []).map((t) => [t.id as string, t.duration_min as number]));
  const now = new Date();
  const latest = new Map<string, AttemptRow>();
  for (const a of (attempts ?? []) as AttemptRow[]) {
    const limit = durations.get(a.test_id);
    if (!a.submitted_at && limit !== undefined && isExpired(a.started_at, limit, now)) {
      await finishAttempt(a.id, studentId);
      a.submitted_at = now.toISOString();
    }
    if (!latest.has(a.test_id)) latest.set(a.test_id, a);
  }
  return (tests ?? []).map((t) => {
    const a = latest.get(t.id as string);
    const count = (t.test_questions as unknown as { count: number }[] | null)?.[0]?.count ?? 0;
    return {
      testId: t.id as string,
      title: t.title as string,
      durationMin: t.duration_min as number,
      questionCount: count,
      state: !a ? "new" : a.submitted_at ? "submitted" : "in_progress",
      attemptId: a?.id ?? null,
      submittedAt: a?.submitted_at ?? null,
      mine: t.created_for === studentId,
      createdAt: t.created_at as string,
    };
  });
}

export interface PlayerQuestion {
  id: string;
  position: number;
  subject: SubjectId;
  /** "Answer any N" block this question belongs to (Section B), if any. */
  group: { id: string; evaluateFirst: number; size: number } | null;
  stemEn: string;
  stemHi: string | null;
  /** the Hindi is an AI translation (checked twice), not the official paper's */
  hiAi: boolean;
  diagramUrl: string | null;
  /** The picture is the whole question with its options (JEE Main papers); option texts are empty. */
  pictureOnly?: boolean;
  diagramUrlHi?: string | null;
  /** One or more options are correct: the student ticks several (JEE Advanced). */
  multi?: boolean;
  /** Marks printed for this question's section, when they differ from the pattern. */
  marks?: { correct: number; wrong: number; partial: boolean };
  options: { label: OptionLabel; textEn: string; textHi: string | null }[];
}

export interface PlayerData {
  attemptId: string;
  testId: string;
  title: string;
  startedAt: string;
  deadline: string;
  submitted: boolean;
  serverNow: string;
  questions: PlayerQuestion[];
  responses: Record<string, PlayerResponse>;
}

interface QRow {
  position: number;
  questions: {
    id: string;
    q_no: number | null;
    subject_id: SubjectId;
    stem_en: string;
    stem_hi: string | null;
    stem_hi_source: string | null;
    diagram_path: string | null;
    diagram_path_hi: string | null;
    picture_only: boolean;
    multi_correct: boolean;
    marks_correct: number | null;
    marks_wrong: number | null;
    marks_partial: boolean;
    question_options: { label: string; text_en: string; text_hi: string | null }[];
  } | null;
}

/** Everything the player needs, or null if the attempt is not the student's. Closes it if time ran out. */
export async function getPlayerData(attemptId: string, studentId: string): Promise<PlayerData | null> {
  const supabase = await getSupabaseServer();
  const { data: a } = await supabase
    .from("attempts")
    .select("id, test_id, started_at, submitted_at, tests(title, duration_min, pattern_id)")
    .eq("id", attemptId)
    .maybeSingle();
  if (!a) return null;
  const test = a.tests as unknown as { title: string; duration_min: number; pattern_id: string };
  const pattern = getPattern(test.pattern_id);
  let submitted = a.submitted_at !== null;
  if (!submitted && isExpired(a.started_at, test.duration_min, new Date())) {
    await finishAttempt(a.id, studentId);
    submitted = true;
  }

  const [{ data: rows }, { data: resp }] = await Promise.all([
    supabase
      .from("test_questions")
      .select("position, questions(id, q_no, subject_id, stem_en, stem_hi, stem_hi_source, diagram_path, diagram_path_hi, picture_only, multi_correct, marks_correct, marks_wrong, marks_partial, question_options(label, text_en, text_hi))")
      .eq("test_id", a.test_id)
      .order("position"),
    supabase.from("responses").select("question_id, chosen, marked_for_review, numeric_answer, chosen_multi").eq("attempt_id", a.id),
  ]);

  const questions: PlayerQuestion[] = ((rows ?? []) as unknown as QRow[])
    .filter((r) => r.questions)
    .map((r) => {
      const q = r.questions!;
      const g = pattern ? optionalGroupOf(pattern, q.subject_id, q.q_no) : null;
      return {
        id: q.id,
        position: r.position,
        subject: q.subject_id,
        group: g ? { id: g.id, evaluateFirst: g.evaluateFirst, size: g.toQ - g.fromQ + 1 } : null,
        stemEn: q.stem_en,
        stemHi: q.stem_hi,
        hiAi: q.stem_hi_source === "ai",
        diagramUrl: q.diagram_path ? `/${q.diagram_path.replace(/^\/+/, "")}` : null,
        ...(q.picture_only ? { pictureOnly: true, diagramUrlHi: q.diagram_path_hi ? `/${q.diagram_path_hi.replace(/^\/+/, "")}` : null } : {}),
        ...(q.multi_correct ? { multi: true } : {}),
        ...(q.marks_correct !== null && q.marks_wrong !== null
          ? { marks: { correct: q.marks_correct, wrong: q.marks_wrong, partial: q.marks_partial } }
          : {}),
        options: [...q.question_options]
          .filter((o) => isOptionLabel(o.label))
          .sort((x, y) => x.label.localeCompare(y.label))
          .map((o) => ({ label: o.label as OptionLabel, textEn: o.text_en, textHi: o.text_hi })),
      };
    });

  const responses: Record<string, PlayerResponse> = {};
  for (const r of resp ?? []) {
    responses[r.question_id] = {
      chosen: isOptionLabel(r.chosen) ? r.chosen : null,
      marked: Boolean(r.marked_for_review),
      ...(r.numeric_answer ? { numeric: r.numeric_answer as string } : {}),
      ...(r.chosen_multi ? { multi: toLabels(r.chosen_multi as string) } : {}),
    };
  }
  return {
    attemptId: a.id,
    testId: a.test_id,
    title: test.title,
    startedAt: a.started_at,
    deadline: deadlineOf(a.started_at, test.duration_min),
    submitted,
    serverNow: new Date().toISOString(),
    questions,
    responses,
  };
}
