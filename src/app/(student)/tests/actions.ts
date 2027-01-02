"use server";

import { buildPaceDrill } from "@/lib/agent/examSkillsServer";
import { yearMockTest } from "@/lib/agent/yearMockServer";
import { postMortemRetryTest } from "@/lib/agent/postMortemServer";
import { sheetTestIds } from "@/lib/agent/sheetServer";
import { predictionSections } from "@/lib/goalTest";
import { getPrediction } from "@/lib/agent/weeklyMock";
import { redirect } from "next/navigation";
import { getSupabaseServer } from "@/lib/supabaseServer";
import { getConsentState, getProfile, getSessionUser } from "@/lib/auth/dal";
import { finishAttempt } from "@/lib/tests/data";
import { NUMERIC_INPUT, clampVisitSeconds, isLabelList, isOptionLabel, type PendingSave } from "@/lib/player";
import { MOCK_SCOPES, type MockScope } from "@/config/neetPattern";
import { CHAPTER_TEST_SIZES, createAdvancedTest, createBuiltTest, createQuestionListTest, diagnosticRequest, mockRequest } from "@/lib/tests/builder";
import { nextAdvancedMock } from "@/lib/jee/advancedMockServer";
import { getPracticeState } from "@/lib/practiceServer";
import { MAX_REVISION } from "@/lib/practiceInsights";
import type { BuildRequest } from "@/lib/agents/testBuilder";
import type { MsgKey } from "@/lib/i18n";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const QID = /^[A-Za-z0-9_\-]{1,80}$/;
const CHAPTER_ID = /^[a-z0-9-]{1,40}$/;

/** Signed-in, onboarded student whose progress may be tracked (parental consent for under-18s), or a redirect. */
async function requireTrackedStudent() {
  const user = await getSessionUser();
  if (!user) redirect("/login?next=/tests");
  const profile = await getProfile();
  if (!profile?.onboarded) redirect("/onboarding");
  if (!(await getConsentState(profile)).tracking) redirect("/profile");
  return { user, profile };
}

/** Start a test, or resume the open attempt for it. */
export async function startTest(fd: FormData): Promise<void> {
  const testId = String(fd.get("testId") ?? "");
  if (!UUID.test(testId)) redirect("/tests");
  const { user } = await requireTrackedStudent();
  await openAttempt(testId, user.id);
}

/** Resume or create the attempt and go to the player. Runs AS the student (RLS checks the test is theirs to take). */
async function openAttempt(testId: string, userId: string): Promise<never> {
  const supabase = await getSupabaseServer();
  const open = await supabase.from("attempts").select("id").eq("test_id", testId).is("submitted_at", null).maybeSingle();
  if (open.data) redirect(`/attempts/${open.data.id}`);

  const { data, error } = await supabase.from("attempts").insert({ test_id: testId, student_id: userId }).select("id").single();
  if (error || !data) {
    // Lost a race with a second tab: use the attempt that won.
    const again = await supabase.from("attempts").select("id").eq("test_id", testId).is("submitted_at", null).maybeSingle();
    if (again.data) redirect(`/attempts/${again.data.id}`);
    redirect("/tests");
  }
  redirect(`/attempts/${data.id}`);
}

export interface SaveResult {
  saved: string[];
  /** The attempt no longer accepts answers (time up or submitted). */
  closed: boolean;
}

/**
 * Save a batch of answers. The database decides whether each one is still allowed (own attempt, question in the
 * test, before the deadline); anything else is reported back as not saved.
 */
export async function saveAnswers(attemptId: string, batch: PendingSave[]): Promise<SaveResult> {
  if (!UUID.test(attemptId) || !Array.isArray(batch) || batch.length > 200) return { saved: [], closed: false };
  const user = await getSessionUser();
  if (!user) return { saved: [], closed: true };
  const supabase = await getSupabaseServer();

  const clean = batch.filter(
    (s) =>
      s &&
      QID.test(String(s.questionId)) &&
      (s.chosen === null || isOptionLabel(s.chosen)) &&
      (s.numeric === undefined || s.numeric === null || (typeof s.numeric === "string" && s.numeric.length <= 20 && NUMERIC_INPUT.test(s.numeric))) &&
      (s.multi === undefined || (Array.isArray(s.multi) && s.multi.length === 0) || isLabelList(s.multi)),
  );
  if (clean.length === 0) return { saved: [], closed: false };

  const { data: existing } = await supabase
    .from("responses")
    .select("question_id, time_taken_sec")
    .eq("attempt_id", attemptId)
    .in("question_id", clean.map((s) => s.questionId));
  const prevTime = new Map((existing ?? []).map((r) => [r.question_id as string, (r.time_taken_sec as number | null) ?? 0]));

  const rows = clean.map((s) => ({
    attempt_id: attemptId,
    question_id: s.questionId,
    // a numerical-value answer is saved in its own column; one row never holds both kinds (DB check)
    chosen: s.numeric || s.multi?.length ? null : s.chosen,
    numeric_answer: s.numeric && !s.multi?.length ? s.numeric : null,
    chosen_multi: s.multi?.length ? [...s.multi].sort().join(",") : null,
    marked_for_review: Boolean(s.marked),
    time_taken_sec: (prevTime.get(s.questionId) ?? 0) + clampVisitSeconds(Number(s.addSeconds)),
  }));
  const { error } = await supabase.from("responses").upsert(rows, { onConflict: "attempt_id,question_id" });
  if (!error) return { saved: clean.map((s) => s.questionId), closed: false };

  // Row-level security refused: find out whether the attempt is closed.
  const { data: a } = await supabase.from("attempts").select("submitted_at").eq("id", attemptId).maybeSingle();
  return { saved: [], closed: !a || a.submitted_at !== null || error.code === "42501" };
}

/** Submit: close the attempt and mark it (deterministic Marker), then show the report card. */
export async function submitAttempt(attemptId: string): Promise<void> {
  if (!UUID.test(attemptId)) redirect("/tests");
  const user = await getSessionUser();
  if (!user) redirect("/login?next=/tests");
  const supabase = await getSupabaseServer();
  const { data: a } = await supabase.from("attempts").select("id").eq("id", attemptId).maybeSingle();
  if (!a) redirect("/tests");
  await finishAttempt(attemptId, user.id);
  redirect(`/attempts/${attemptId}/report`);
}

export interface BuildState {
  error: MsgKey | null;
}

/** Build a personal test (S11) and start it straight away. */
export async function buildTest(_prev: BuildState, fd: FormData): Promise<BuildState> {
  const { user, profile } = await requireTrackedStudent();
  const kind = fd.get("kind");
  let req: BuildRequest;
  const asked = String(fd.get("scope") ?? "full");
  const scope: MockScope = (MOCK_SCOPES as string[]).includes(asked) ? (asked as MockScope) : "full";
  if (kind === "mock") {
    req = mockRequest(scope);
  } else {
    const chapterIds = fd.getAll("chapter").map(String).filter((id) => CHAPTER_ID.test(id)).slice(0, 40);
    const count = Number(fd.get("count"));
    if (chapterIds.length === 0) return { error: "errPickChapter" };
    if (!(CHAPTER_TEST_SIZES as readonly number[]).includes(count)) return { error: "errBuildFailed" };
    if (fd.get("level") === "advanced" && profile.exam === "jee-main") {
      const adv = await createAdvancedTest(user.id, chapterIds, count, profile.preferredLanguage);
      if (!adv.ok) return { error: adv.error };
      await openAttempt(adv.testId, user.id);
    }
    req = { kind: "chapter", chapterIds, count };
  }
  const out = await createBuiltTest(user.id, req, profile.preferredLanguage, scope, profile.exam);
  if (!out.ok) return { error: out.error };
  await openAttempt(out.testId, user.id);
  return { error: null };
}

/** Start the diagnostic test (40 questions, 10 per subject) from the Today screen. */
export async function startDiagnostic(): Promise<void> {
  const { user, profile } = await requireTrackedStudent();
  const out = await createBuiltTest(user.id, diagnosticRequest(), profile.preferredLanguage, "diagnostic");
  if (!out.ok) redirect("/tests/new");
  await openAttempt(out.testId, user.id);
}

/** A short test that fills exactly the answers the score prediction still needs, per subject (Goal Agent card). */
export async function startPredictionTest(): Promise<void> {
  const { user, profile } = await requireTrackedStudent();
  const p = await getPrediction();
  const sections = predictionSections(Object.fromEntries(p.parts.map((x) => [x.group, x.prediction.needed])));
  if (sections.length === 0) redirect("/today");
  const out = await createBuiltTest(user.id, { kind: "mock", sections }, profile.preferredLanguage, "diagnostic");
  if (!out.ok) redirect("/tests/new");
  await openAttempt(out.testId, user.id);
}

/** Revise the mistakes that are due today (spaced revision). The list is worked out again here, never sent by the page. */
export async function startMistakeRevision(): Promise<void> {
  const { user, profile } = await requireTrackedStudent();
  const state = await getPracticeState(user.id, profile.preferredLanguage, new Date(), profile.exam);
  const ids = state.due.slice(0, MAX_REVISION).map((d) => d.questionId);
  if (ids.length === 0) redirect("/notebook");
  const title = profile.preferredLanguage === "hi" ? "गलतियों का दोहराव" : "Mistake revision";
  const out = await createQuestionListTest(user.id, ids, title, undefined, profile.exam);
  if (!out.ok) redirect("/notebook");
  await openAttempt(out.testId, user.id);
}

/** A 15-question test on the student's weakest chapters (lowest accuracy so far). */
export async function startWeakPractice(): Promise<void> {
  const { user, profile } = await requireTrackedStudent();
  const state = await getPracticeState(user.id, profile.preferredLanguage, new Date(), profile.exam);
  if (state.weak.length === 0) redirect("/tests/new");
  if (profile.exam === "jee-main" && profile.jeeGoal === "advanced") {
    const adv = await createAdvancedTest(user.id, state.weak.map((w) => w.chapterId), 15, profile.preferredLanguage);
    if (adv.ok) await openAttempt(adv.testId, user.id);
  }
  const out = await createBuiltTest(user.id, { kind: "chapter", chapterIds: state.weak.map((w) => w.chapterId), count: 15 }, profile.preferredLanguage, "full", profile.exam);
  if (!out.ok) redirect("/tests/new");
  await openAttempt(out.testId, user.id);
}

/** Pace drill (exam skills): 20 questions at 45 seconds each from chapters the student already knows. */
export async function startPaceDrill(): Promise<void> {
  const { user } = await requireTrackedStudent();
  const out = await buildPaceDrill(user.id);
  if (!out.ok) redirect(`/mock/strategy?drill=${out.error}`);
  await openAttempt(out.testId, user.id);
}

/** A real past paper in today's NEET pattern (year mock): reuse or build the student's test, then open it. */
export async function startYearMock(fd: FormData): Promise<void> {
  const key = String(fd.get("source") ?? "");
  if (!/^\d{4}_[A-Za-z-]+_[a-z0-9]+$/.test(key)) redirect("/mock");
  const { user } = await requireTrackedStudent();
  const out = await yearMockTest(user.id, key);
  if (!out.ok) redirect(`/mock?ym=${out.error}#papers`);
  await openAttempt(out.testId, user.id);
}

/** Full JEE Advanced mock: makes both papers (or uses an unfinished mock) and opens the first open one. */
export async function startAdvancedMock(): Promise<void> {
  const { user, profile } = await requireTrackedStudent();
  if (profile.exam !== "jee-main") redirect("/mock");
  const out = await nextAdvancedMock(user.id);
  if (!out.ok) redirect(`/mock?adv=${out.error}#advanced`);
  await openAttempt(out.testId, user.id);
}

/** Mock post-mortem: one new similar question for each of the 10 mistakes worth the most marks. */
export async function startPostMortemRetry(fd: FormData): Promise<void> {
  const attemptId = String(fd.get("attempt") ?? "");
  if (!/^[0-9a-f-]{36}$/i.test(attemptId)) redirect("/progress");
  const { user, profile } = await requireTrackedStudent();
  const out = await postMortemRetryTest(user.id, attemptId, profile.preferredLanguage);
  if (!out.ok) redirect(`/mock/review/${attemptId}?e=${out.error}`);
  await openAttempt(out.testId, user.id);
}

/** Revision sheet: "Test yourself" — 5 questions on the chapter's most-asked NCERT lines, a minute each. */
export async function startSheetTest(fd: FormData): Promise<void> {
  const chapterId = String(fd.get("chapter") ?? "");
  if (!/^[a-z]{3}\d{2}-ch\d{2}$/.test(chapterId)) redirect("/ncert");
  const { user } = await requireTrackedStudent();
  const ids = await sheetTestIds(chapterId, user.id);
  if (ids.length < 3) redirect(`/ncert/sheet/${chapterId}?e=errNotEnough`);
  const out = await createQuestionListTest(user.id, ids, `Revision check (${ids.length} questions)`, 1);
  if (!out.ok) redirect(`/ncert/sheet/${chapterId}?e=${out.error}`);
  await openAttempt(out.testId, user.id);
}
