import "server-only";
import { pageAll } from "@/lib/db/pageAll";
import type { SupabaseClient } from "@supabase/supabase-js";
import { getSupabaseAdminServer } from "@/lib/supabaseServer";
import { CHAPTER_TEST_PATTERN, MINUTES_PER_QUESTION, NEET_UG_PATTERN, SUBJECTS, totalQuestions, type SubjectId } from "@/config/neetPattern";
import { canTrack } from "@/lib/consent";
import type { ConceptInfo, CoachReport, MasteryState } from "@/lib/agents/coach";
import { pickQuestions, type PoolQuestion } from "@/lib/agents/testBuilder";
import { memoryCount, memoryPicks, withMemoryChecks } from "@/lib/agents/memory";
import { followupsForMission, markScheduled, recordFollowupAnswers } from "@/lib/agent/doubtsServer";
import { withDiagrams } from "@/lib/agents/diagrams";
import {
  addDays,
  decideMission,
  MISSION_SIZE,
  indiaDate,
  pickForConcepts,
  type AgentState,
  type ConceptPoolQuestion,
  type MissionDecision,
  type PastMission,
  type ReviewCandidate,
} from "@/lib/agents/studyAgent";
import type { MarkingResult } from "@/lib/types";
import { MASTERY_COLUMNS, linePriority, lineStatus, stateFromRow, type LineStatus, type MasteryRow, type Tier } from "@/lib/lines";
import { activeModels, modelVersions } from "@/lib/models";
import { jeeFocus } from "@/config/jeeDates";
import { createJeeMission } from "@/lib/jee/missionServer";
import { mistakeQueue } from "@/lib/practiceInsights";
import { goalFor, planFocusFor, mockRulesFor } from "./goal";
import { activeAdjustments, coordinateDaily } from "./coordinatorServer";
import { applyToDecision, applyToState, pausesMocks } from "@/lib/agents/coordinator";
import { EMPTY_MEMORY, mockCall, sizeCall, type CouncilMemory } from "@/lib/agents/council";
import { getWellbeingNudge } from "@/lib/wellbeingServer";
import { buildTeach, teachHistory, type TeachPayload } from "./teachServer";
import type { WrongAnswer } from "@/lib/agents/teachFirst";
import { MIN_STUDENT_N, expectedRight, skipInMission, twinBonus, type QuestionStat } from "@/lib/agents/twin";
import { ruleMessage } from "@/lib/agents/mockAnalyst";
import { fixSet, topMisconception, FIX_SIZE } from "@/lib/agents/misconceptionAgent";
import { breakAfter } from "@/lib/agents/fatigue";
import type { Misconception } from "@/lib/misconception";

/**
 * Server side of the Study Agent. Service role (it reads answer-key status and other students' data must never
 * mix: every query is scoped to one student id). Missions are created only for students whose progress may be
 * tracked (adults, or minors with parental consent — DPDP Act).
 */

/** Older Biology concept models, used only when the active Biology model has no rows yet. */
const FORECAST_MODELS = ["s7-recency-v3", "s7-recency-v2", "s7-recency-v1"];
const HISTORY_DAYS = 21;


export async function logEvent(db: SupabaseClient, studentId: string | null, agent: string, action: string, detail: object = {}) {
  await db.from("agent_events").insert({ student_id: studentId, agent, action, detail });
}

async function mayTrack(db: SupabaseClient, studentId: string): Promise<boolean> {
  const { data } = await db
    .from("profiles")
    .select("onboarded_at, is_minor, parental_consent_at")
    .eq("id", studentId)
    .maybeSingle();
  if (!data) return false;
  return canTrack({ onboarded: data.onboarded_at !== null, isMinor: data.is_minor, parentalConsentAt: data.parental_consent_at });
}

export interface Shared {
  concepts: ConceptInfo[];
  chapterOrder: Map<string, number>;
  pool: { id: string; subject: SubjectId; chapterId: string; conceptId: string | null; qNo: number | null; diagram: boolean }[];
  /** question → the NCERT lines it tests, with their tier */
  questionLines: Map<string, { lineId: string; tier: Tier }[]>;
  /** Weekly item-response fit per question (scripts/ml/irt_fit.py); empty until there are answers. */
  questionStats: Map<string, QuestionStat>;
}

/** Data that is the same for every student (cached per process run, e.g. one cron run). */
export async function loadShared(db: SupabaseClient): Promise<Shared> {
  const models = await activeModels(db);
  const { concept } = models;
  const versions = modelVersions(models, "concept"); // one per subject group
  const [concepts, chapters, forecasts, questions, links, qlines] = await Promise.all([
    db.from("concepts").select("id, chapter_id, name_en").eq("in_current_syllabus", true),
    db.from("chapters").select("id, ncert_class, ncert_chapter_no, in_current_syllabus").order("ncert_class").order("ncert_chapter_no"),
    db
      .from("forecasts")
      .select("model_version, concept_id, probability")
      .eq("target_year", concept.targetYear)
      .in("model_version", [...new Set([...versions, ...FORECAST_MODELS])])
      .limit(5000),
    pageAll<{ id: string; subject_id: SubjectId; chapter_id: string; q_no: number | null; has_diagram: boolean }>((f, t) =>
      db
        .from("questions")
        .select("id, subject_id, chapter_id, q_no, has_diagram").eq("exam", "neet")
        .eq("status", "approved")
        .in("subject_id", SUBJECTS)
        .neq("key_status", "disputed")
        .not("answer", "is", null)
        .not("chapter_id", "is", null)
        .order("id")
        .range(f, t),
    ),
    pageAll<{ question_id: string; concept_id: string; weight: number }>((f, t) =>
      db.from("question_concepts").select("question_id, concept_id, weight").order("question_id").range(f, t),
    ),
    pageAll<{ question_id: string; line_id: string; ncert_lines: { tier: Tier } | null }>((f, t) =>
      db.from("question_lines").select("question_id, line_id, ncert_lines(tier)").order("question_id").order("line_id").range(f, t),
    ),
  ]);
  const questionLines = new Map<string, { lineId: string; tier: Tier }[]>();
  for (const l of qlines) {
    if (!l.ncert_lines) continue;
    questionLines.set(l.question_id, [...(questionLines.get(l.question_id) ?? []), { lineId: l.line_id, tier: l.ncert_lines.tier }]);
  }
  const live = new Set((chapters.data ?? []).filter((c) => c.in_current_syllabus).map((c) => c.id as string));
  const chapterOrder = new Map((chapters.data ?? []).map((c, i) => [c.id as string, i]));
  const has = (m: string) => (forecasts.data ?? []).some((f) => f.model_version === m);
  const bio = [concept.model, ...FORECAST_MODELS].find(has);
  const use = new Set([...versions.filter(has), ...(bio ? [bio] : [])]);
  // Concept ids are unique across subjects, so one map holds every subject's probabilities.
  const prob = new Map(
    (forecasts.data ?? []).filter((f) => use.has(f.model_version as string)).map((f) => [f.concept_id as string, Number(f.probability)]),
  );
  const main = new Map<string, { c: string; w: number }>();
  for (const l of links) {
    const cur = main.get(l.question_id);
    if (!cur || l.weight > cur.w) main.set(l.question_id, { c: l.concept_id, w: Number(l.weight) });
  }
  const statRows = await pageAll<{ question_id: string; difficulty: number; flag: string | null }>((f, t) =>
    db.from("question_stats").select("question_id, difficulty, flag").order("question_id").range(f, t),
  ).catch(() => []);
  return {
    questionStats: new Map(statRows.map((r) => [r.question_id, { difficulty: Number(r.difficulty), flag: r.flag }])),
    concepts: (concepts.data ?? [])
      .filter((c) => live.has(c.chapter_id as string))
      .map((c) => ({ id: c.id as string, chapterId: c.chapter_id as string, name: c.name_en as string, probability: prob.get(c.id as string) ?? 0 })),
    chapterOrder,
    questionLines,
    pool: questions
      .filter((q) => live.has(q.chapter_id))
      .map((q) => ({ id: q.id, subject: q.subject_id, chapterId: q.chapter_id, conceptId: main.get(q.id)?.c ?? null, qNo: q.q_no, diagram: q.has_diagram })),
  };
}

async function loadStudent(db: SupabaseClient, studentId: string, today: string, shared: Shared) {
  const since = new Date(Date.now() - HISTORY_DAYS * 86_400_000).toISOString();
  const [mastery, missions, attempts, answered] = await Promise.all([
    db.from("concept_mastery").select("concept_id, mastery, attempts_count").eq("student_id", studentId),
    db
      .from("daily_missions")
      .select("mission_date, kind, status, focus, completed_at, teach")
      .eq("student_id", studentId)
      .order("mission_date", { ascending: false })
      .limit(30),
    db
      .from("attempts")
      .select("submitted_at, result, coach_report, tests(kind)")
      .eq("student_id", studentId)
      .not("result", "is", null)
      .gte("submitted_at", since)
      .order("submitted_at"),
    pageAll<{ question_id: string }>((f, t) =>
      db
        .from("responses")
        .select("question_id, attempts!inner(student_id)")
        .eq("attempts.student_id", studentId)
        .not("chosen", "is", null)
        .order("question_id")
        .range(f, t),
    ),
  ]);

  let lastCoach: CoachReport | null = null;
  let lastMockDate: string | null = null;
  for (const a of attempts.data ?? []) {
    const date = indiaDate(new Date(a.submitted_at as string));
    if (a.coach_report) lastCoach = a.coach_report as CoachReport;
    const kind = (a.tests as unknown as { kind: string } | null)?.kind;
    // A full paper or the Biology half counts as the mock; a 45-question Physics or Chemistry part does not.
    if (kind === "mock" && (a.result as MarkingResult).questions.length >= 85) lastMockDate = date;
  }
  const inPool = new Set(shared.pool.map((q) => q.id));
  // Wrong picks (question + chosen option) for the misconception agent.
  const wrongPicks = (attempts.data ?? []).flatMap((a) =>
    ((a.result as MarkingResult).questions ?? []).filter((q) => q.outcome === "wrong" && q.chosen).map((q) => ({ questionId: q.questionId, chosen: q.chosen as string })),
  );
  // Review = the spaced schedule's due mistakes (same model as the practice page), most forgotten first.
  const schedule = mistakeQueue(
    (attempts.data ?? []).flatMap((a) =>
      ((a.result as MarkingResult).questions ?? [])
        .filter((q) => q.outcome === "correct" || q.outcome === "wrong")
        .map((q) => ({ questionId: q.questionId, at: a.submitted_at as string, correct: q.outcome === "correct" })),
    ),
    new Date(),
  );
  const reviewCandidates: ReviewCandidate[] = schedule.due
    .filter((d) => inPool.has(d.questionId))
    .map((d) => {
      const on = indiaDate(new Date(d.dueAt));
      return { questionId: d.questionId, wrongOn: on, dueOn: on };
    });

  const past: PastMission[] = (missions.data ?? []).map((m) => ({
    date: m.mission_date as string,
    kind: m.kind as PastMission["kind"],
    status: m.status as PastMission["status"],
    focusIds: ((m.focus as { conceptId: string }[]) ?? []).map((f) => f.conceptId),
  }));
  const mockMission = past.find((m) => m.kind === "mock" && m.status === "done");
  if (mockMission && (!lastMockDate || mockMission.date > lastMockDate)) lastMockDate = mockMission.date;

  const state: AgentState = {
    today,
    concepts: shared.concepts,
    mastery: new Map<string, MasteryState>(
      (mastery.data ?? []).map((r) => [r.concept_id as string, { mastery: Number(r.mastery), attempts: Number(r.attempts_count) }]),
    ),
    missions: past,
    lastMockDate,
    reviewCandidates,
    lastCoach: lastCoach?.summary ?? null,
  };
  const lineRows = await pageAll<MasteryRow>((f, t) =>
    db
      .from("line_mastery")
      .select(MASTERY_COLUMNS)
      .eq("student_id", studentId)
      .order("line_id")
      .range(f, t),
  );
  const now = new Date();
  const lineStatusOf = new Map(
    lineRows.map((r) => [
      r.line_id,
      lineStatus(stateFromRow(r), now),
    ]),
  );
  const { data: ability } = await db.from("student_ability").select("theta, n").eq("student_id", studentId).maybeSingle();
  const theta = ability && Number(ability.n) >= MIN_STUDENT_N ? Number(ability.theta) : null;
  // Wrong answers with their chapter and day (teach first: the NCERT lines behind the student's own mistakes).
  const wrongs: WrongAnswer[] = (attempts.data ?? []).flatMap((a) =>
    ((a.result as MarkingResult).questions ?? [])
      .filter((q) => q.outcome === "wrong")
      .map((q) => ({ questionId: q.questionId, chapterId: q.chapterId, chosen: q.chosen, day: indiaDate(new Date(a.submitted_at as string)) })),
  );
  const history = teachHistory((missions.data ?? []).map((m) => ({ mission_date: m.mission_date as string, teach: m.teach })));
  const lineStateOf = new Map(lineRows.map((r) => [r.line_id, stateFromRow(r)]));
  return { state, seen: new Set(answered.map((r) => r.question_id)), lineStatusOf, lineStateOf, theta, wrongPicks, wrongs, history };
}

/** How much the NCERT lines a question tests need work for this student (0 when it has no line or all are mastered). */
function questionNeed(qid: string, shared: Shared, lineStatusOf: Map<string, LineStatus>): number {
  return Math.max(0, ...(shared.questionLines.get(qid) ?? []).map((l) => linePriority(l.tier, lineStatusOf.get(l.lineId) ?? "unseen")));
}

/** Gold / high NCERT lines in these questions that the student has not mastered yet. */
function unmasteredHighYieldLines(ids: string[], shared: Shared, lineStatusOf: Map<string, LineStatus>): number {
  const lines = new Set<string>();
  for (const id of ids) {
    for (const l of shared.questionLines.get(id) ?? []) {
      const st = lineStatusOf.get(l.lineId) ?? "unseen";
      if ((l.tier === "gold" || l.tier === "high") && st !== "mastered") lines.add(l.lineId);
    }
  }
  return lines.size;
}

function buildQuestionIds(decision: MissionDecision, shared: Shared, seen: Set<string>, lineStatusOf: Map<string, LineStatus>, theta: number | null = null): string[] {
  if (decision.kind === "mock") {
    const pool: PoolQuestion[] = shared.pool.map((q) => ({
      id: q.id,
      subject: q.subject,
      chapterId: q.chapterId,
      chapterOrder: shared.chapterOrder.get(q.chapterId) ?? 0,
      qNo: q.qNo,
      seen: seen.has(q.id),
      diagram: q.diagram,
    }));
    return pickQuestions(pool, { kind: "mock", sections: NEET_UG_PATTERN.sections }).ids;
  }
  const conceptPool: ConceptPoolQuestion[] = shared.pool
    .filter((q) => q.conceptId && !skipInMission(shared.questionStats.get(q.id)))
    .map((q) => ({
      id: q.id,
      conceptId: q.conceptId!,
      chapterId: q.chapterId,
      seen: seen.has(q.id),
      // NCERT-line need + the twin's "about 70% chance" zone for this student (0 until abilities are fitted).
      priority: questionNeed(q.id, shared, lineStatusOf) + twinBonus(theta, shared.questionStats.get(q.id)),
    }));
  const fresh = pickForConcepts(conceptPool, decision.focus, decision.totalQuestions - decision.reviewIds.length, new Set(decision.reviewIds));
  // Biology diagram questions at the real paper's rate; review items stay as they are
  return withDiagrams(
    [...decision.reviewIds, ...fresh],
    shared.pool.map((q) => ({ id: q.id, subject: q.subject, chapterId: q.chapterId, diagram: q.diagram, seen: seen.has(q.id) })),
    { keep: new Set(decision.reviewIds), anyChapter: true },
  );
}

async function misconceptionFix(db: SupabaseClient, picks: { questionId: string; chosen: string }[], s: Shared, seen: Set<string>, inMission: Set<string>) {
  const recent = picks.slice(-60);
  const { data: tagged } = await db
    .from("option_misconceptions")
    .select("question_id, label, misconception")
    .in("question_id", [...new Set(recent.map((p) => p.questionId))]);
  const tagOf = new Map((tagged ?? []).map((t) => [`${t.question_id}:${t.label}`, t.misconception as Misconception]));
  const top = topMisconception(recent.map((p) => tagOf.get(`${p.questionId}:${p.chosen}`)).filter((m): m is Misconception => !!m));
  if (!top) return null;
  const { data: cands } = await db.from("option_misconceptions").select("question_id").eq("misconception", top.slip).limit(2000);
  const chapterOf = new Map(s.pool.map((q) => [q.id, q.chapterId]));
  const pool = [...new Set((cands ?? []).map((c) => c.question_id as string))]
    .filter((id) => chapterOf.has(id) && !skipInMission(s.questionStats.get(id)))
    .map((id) => ({ id, chapterId: chapterOf.get(id)! }))
    .sort(() => Math.random() - 0.5);
  return { slip: top.slip, count: top.count, ids: fixSet(pool, seen, inMission).slice(0, FIX_SIZE) };
}

async function fatigueBreak(db: SupabaseClient, studentId: string): Promise<number | null> {
  const { data } = await db
    .from("attempts")
    .select("started_at, result, responses(question_id, answered_at)")
    .eq("student_id", studentId)
    .not("result", "is", null)
    .order("started_at", { ascending: false })
    .limit(10);
  const answers = (data ?? []).flatMap((a) => {
    const right = new Map(((a.result as MarkingResult).questions ?? []).map((q) => [q.questionId, q.outcome === "correct"]));
    const t0 = new Date(a.started_at as string).getTime();
    return ((a.responses as { question_id: string; answered_at: string }[]) ?? [])
      .filter((r) => right.has(r.question_id))
      .map((r) => ({ minute: (new Date(r.answered_at).getTime() - t0) / 60_000, correct: right.get(r.question_id)! }));
  });
  return breakAfter(answers);
}

export type EnsureOutcome = "exists" | "created" | "not_tracked" | "no_questions";

/** Create today's mission for a student if there isn't one. Safe to call often (one per student per day). */
export async function ensureTodayMission(studentId: string, shared?: Shared, db: SupabaseClient = getSupabaseAdminServer()): Promise<EnsureOutcome> {
  const today = indiaDate();
  const { data: existing } = await db
    .from("daily_missions")
    .select("id, status, test_id, tests(exam)")
    .eq("student_id", studentId)
    .eq("mission_date", today)
    .maybeSingle();
  const { data: who } = await db.from("profiles").select("exam, jee_goal, target_year, study_stage").eq("id", studentId).maybeSingle();
  const jee = who?.exam === "jee-main";
  if (existing) {
    const madeFor = (existing.tests as unknown as { exam: string } | null)?.exam ?? "neet";
    const wanted = !jee ? "neet" : jeeFocus(today, { goal: who?.jee_goal === "advanced" ? "advanced" : "main", targetYear: (who?.target_year as number | null) ?? null, class11: who?.study_stage === "class11" }).level === "advanced" ? "jee-advanced" : "jee-main";
    // the student changed exam or goal today and has not opened the other exam's mission: replace it
    if (existing.status !== "ready" || madeFor === wanted) return "exists";
    await db.from("daily_missions").delete().eq("id", existing.id).eq("status", "ready");
    if (existing.test_id) await db.from("tests").delete().eq("id", existing.test_id).eq("created_for", studentId);
  }
  if (!(await mayTrack(db, studentId))) return "not_tracked";

  // Yesterday's unfinished missions expire, so "missed yesterday" is visible to the agent and the student.
  await db.from("daily_missions").update({ status: "expired" }).eq("student_id", studentId).lt("mission_date", today).in("status", ["ready", "started"]);

  if (jee) {
    const m = await createJeeMission(db, studentId, today);
    if (m.outcome !== "exists") await logEvent(db, studentId, "study", m.outcome === "created" ? "mission_created" : "no_questions", { date: today, kind: m.kind, questions: m.questions, exam: "jee-main" });
    return m.outcome;
  }

  // AI coordinator, rules part: missed days, a missed checkpoint, burnout vs push → bounded plan changes before today's mission
  await coordinateDaily(studentId, new Date(), db).catch((e) => console.error(`[coordinator] ${studentId}:`, (e as Error).message));
  const s = shared ?? (await loadShared(db));
  const { state, seen, lineStatusOf, lineStateOf, theta, wrongPicks, wrongs, history } = await loadStudent(db, studentId, today, s);
  // Goal Agent: the student's target score steers subject focus, mission size and mock gap (goalAgent.ts).
  const goal = await goalFor(studentId, new Date(), db).catch(() => null);
  if (goal && goal.status !== "no_goal") {
    state.goal = goal;
    await logEvent(db, studentId, "goal", "plan", { status: goal.status, projected: goal.projected, target: goal.target, perWeek: goal.perWeek, weights: goal.subjectWeight, size: goal.missionSize, mockEvery: goal.mockEveryDays, arms: goal.arms });
  }
  // Full plan (/plan/goal), with or without a target: the course's chapter in each subject and this block's weak
  // chapters lead the mission.
  const planFocus = await planFocusFor(studentId, goal, db).catch(() => null);
  if (planFocus) state.plan = planFocus;
  // the coordinator's active changes: focus chapters lead; a pause blocks mocks; light days / pauses shorten; extra mock day
  const adjustments = await activeAdjustments(db, studentId, today).catch(() => []);
  if (pausesMocks(adjustments, today)) state.lastMockDate = today;
  Object.assign(state, applyToState(state, adjustments, today));
  // Agent council (council.ts): the agents state what they want for today, fixed rules decide, the goal keeps its work.
  const health = await getWellbeingNudge(studentId, new Date(), db).catch(() => "none" as const);
  const memory = await councilMemory(db, studentId, today);
  let raw = decideMission(state);
  let mockMoved = false;
  if (raw.kind === "mock") {
    const studentMock = adjustments.some((x) => x.kind === "extra_mock" && x.startsOn <= today && x.endsOn >= today);
    const mc = mockCall({ mockDue: true, health, memory, studentMock });
    if (mc.postpone) {
      state.lastMockDate = today;
      raw = decideMission(state);
      mockMoved = true;
    }
    raw.reasons.unshift(...mc.reasons);
  }
  const decision = applyToDecision(raw, adjustments, today, totalQuestions(NEET_UG_PATTERN));
  if (decision.kind !== "warmup") {
    const keys = decision.reasons.map((r) => r.key);
    const shortenedBy = keys.includes("rsCoPause") ? "pause" : keys.includes("rsCoLight") ? "light" : keys.includes("rsComeback") || keys.includes("rsWelcomeBack") ? "comeback" : null;
    const sc = sizeCall({
      today,
      size: decision.totalQuestions,
      kind: decision.kind,
      goalSize: state.goal?.missionSize ?? MISSION_SIZE,
      health,
      shortenedBy,
      yesterdayDone: state.missions.some((m) => m.date === addDays(today, -1) && m.status === "done"),
      memory,
      mockMoved,
    });
    decision.totalQuestions = sc.size;
    decision.reasons.unshift(...sc.reasons);
    await logEvent(db, studentId, "council", "day", { day: today, memory: sc.memory, health, disagreed: sc.disagreed, size: sc.size, kind: decision.kind });
  }
  // Mock Analyst: on a mock day, remind the student of their own exam rules from earlier mocks.
  if (decision.kind === "mock") {
    const rules = await mockRulesFor(studentId, db).catch(() => []);
    for (const r of rules.slice(0, 2)) decision.reasons.push(ruleMessage(r));
  }
  let ids = buildQuestionIds(decision, s, seen, lineStatusOf, theta);
  // questions other agents put in on purpose: never replaced by the memory checks
  const protect = new Set<string>(decision.reviewIds);
  // Misconception agent: the slip this student keeps making → 3 questions that test exactly that slip.
  let trap: string | null = null;
  if (decision.kind !== "mock" && wrongPicks.length >= 3) {
    const fix = await misconceptionFix(db, wrongPicks, s, seen, new Set(ids)).catch(() => null);
    if (fix && fix.ids.length) {
      trap = fix.slip;
      ids = [...ids.slice(0, Math.max(0, ids.length - fix.ids.length)), ...fix.ids];
      for (const id of fix.ids) protect.add(id);
      decision.reasons.push({ key: `rsMiscon_${fix.slip}`, vars: { n: fix.count } });
    }
  }
  // Teach first (teachFirst.ts): the NCERT lines behind the student's own mistakes in today's focus chapters, one of
  // their own wrong answers as a worked example, their trap, and fresh questions re-checking lines taught 3 days ago.
  let teach: TeachPayload | null = null;
  if (decision.kind !== "mock" && decision.kind !== "warmup") {
    const built = await buildTeach(db, {
      today,
      focusChapters: decision.focus.map((f) => f.chapterId),
      wrongs,
      questionLines: s.questionLines,
      statusOf: (id) => lineStatusOf.get(id) ?? "unseen",
      taught: history.taught,
      retested: history.retested,
      seen,
      missionIds: ids,
      trap,
    }).catch((e) => {
      console.error(`[teach] ${studentId}:`, (e as Error).message);
      return { teach: null, retestIds: [] as string[] };
    });
    teach = built.teach;
    if (built.retestIds.length) {
      ids = [...ids.slice(0, Math.max(0, ids.length - built.retestIds.length)), ...built.retestIds];
      for (const id of built.retestIds) protect.add(id);
      decision.reasons.push({ key: "rsRetest", vars: { n: built.retestIds.length } });
    }
    if (teach?.lines.length) decision.reasons.push({ key: "rsTeach", vars: { n: teach.lines.length } });
  }
  // Memory agent (memory.ts): the NCERT lines this student practised and is closest to forgetting come back as a few
  // questions, just before they fade; the answers push each fact's next review further out.
  if (decision.kind !== "mock") {
    const picks = memoryPicks({
      now: new Date(),
      count: memoryCount(ids.length, { daysToExam: state.goal?.phase === "revise" ? 0 : null }),
      lines: lineStateOf,
      questionLines: s.questionLines,
      seen,
      inMission: new Set(ids),
    });
    if (picks.length) {
      ids = withMemoryChecks(ids, picks.map((p) => p.questionId), protect);
      decision.reasons.push({ key: "rsMemory", vars: { n: picks.length } });
      await logEvent(db, studentId, "memory", "checks", { date: today, picks });
    }
  }
  // Doubt follow-up (doubtFollowup.ts): a doubt the student asked earlier comes back as a NEW question, to check it is
  // really clear; marked in recordFollowupAnswers when the mission is done.
  let followups: { doubtId: string; questionId: string }[] = [];
  if (decision.kind !== "mock") {
    followups = await followupsForMission(db, studentId, today, seen, new Set(ids)).catch(() => []);
    if (followups.length) {
      ids = withMemoryChecks(ids, followups.map((f) => f.questionId), protect);
      for (const f of followups) protect.add(f.questionId);
      decision.reasons.push({ key: "rsDoubt", vars: { n: followups.length } });
    }
  }
  // Fatigue check: split a long mission when this student's accuracy drops late in a sitting.
  const minutes = decision.kind === "mock" ? NEET_UG_PATTERN.durationMin : Math.round(ids.length * MINUTES_PER_QUESTION);
  const brk = await fatigueBreak(db, studentId).catch(() => null);
  if (brk !== null && minutes > brk) decision.reasons.push({ key: "rsBreak", vars: { m: brk } });
  const expected = decision.kind === "mock" ? null : expectedRight(theta, ids, s.questionStats);
  if (expected) decision.reasons.push({ key: "rsTwin", vars: { r: expected.right, n: expected.of } });
  const lineTargets = decision.kind === "mock" ? 0 : unmasteredHighYieldLines(ids, s, lineStatusOf);
  if (lineTargets > 0) decision.reasons.push({ key: "rsLines", vars: { n: lineTargets } });
  if (ids.length < Math.min(10, decision.totalQuestions)) {
    await logEvent(db, studentId, "study", "no_questions", { kind: decision.kind, found: ids.length });
    return "no_questions";
  }

  const isMock = decision.kind === "mock";
  const label = new Date(`${today}T00:00:00Z`).toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "UTC" });
  const { data: test, error } = await db
    .from("tests")
    .insert({
      kind: isMock ? "mock" : "daily",
      pattern_id: isMock ? NEET_UG_PATTERN.id : CHAPTER_TEST_PATTERN.id,
      title: isMock ? `Daily mission · ${label} · NEET mock (${ids.length} questions)` : `Daily mission · ${label} (${ids.length} questions)`,
      created_for: studentId,
      duration_min: isMock
        ? Math.max(5, Math.round((NEET_UG_PATTERN.durationMin * ids.length) / 180))
        : Math.max(5, Math.round(ids.length * MINUTES_PER_QUESTION)),
    })
    .select("id")
    .single();
  if (error || !test) throw new Error("could not create the mission test");
  const { error: e2 } = await db.from("test_questions").insert(ids.map((question_id, i) => ({ test_id: test.id, question_id, position: i + 1 })));
  if (e2) {
    await db.from("tests").delete().eq("id", test.id);
    throw new Error("could not add questions to the mission test");
  }
  const { error: e3 } = await db.from("daily_missions").insert({
    student_id: studentId,
    mission_date: today,
    kind: decision.kind,
    test_id: test.id,
    focus: decision.focus,
    reasons: decision.reasons,
    review_count: decision.reviewIds.length,
    teach,
  });
  if (e3) {
    // Another request created today's mission first (unique student + date): keep theirs.
    await db.from("tests").delete().eq("id", test.id);
    return "exists";
  }
  if (followups.length) await markScheduled(db, followups.filter((f) => ids.includes(f.questionId)), today);
  await logEvent(db, studentId, "study", "mission_created", {
    date: today,
    kind: decision.kind,
    questions: ids.length,
    review: decision.reviewIds.length,
    focus: decision.focus.map((f) => f.conceptId),
  });
  return "created";
}

/** Called after an attempt is marked: if it was a mission's test, the mission is done (agent learns from it). */
export async function completeMission(db: SupabaseClient, studentId: string, attemptId: string, testId: string, result: MarkingResult) {
  const { data } = await db
    .from("daily_missions")
    .update({
      status: "done",
      attempt_id: attemptId,
      score: result.total.score,
      max_score: result.total.maxScore,
      completed_at: new Date().toISOString(),
    })
    .eq("student_id", studentId)
    .eq("test_id", testId)
    .neq("status", "done")
    .select("mission_date, kind");
  if (data && data.length > 0) {
    await logEvent(db, studentId, "study", "mission_done", { date: data[0].mission_date, score: result.total.score, max: result.total.maxScore });
  }
  // doubt follow-ups answered in this test (any test, not only a mission): passed, one more try later, or failed
  const answers = result.questions.filter((q) => q.outcome !== "unattempted").map((q) => ({ questionId: q.questionId, correct: q.outcome === "correct" }));
  const fu = await recordFollowupAnswers(db, studentId, answers, indiaDate()).catch(() => null);
  if (fu && fu.passed + fu.retry + fu.failed > 0) await logEvent(db, studentId, "doubts", "followup_answered", fu);
}

/** The scheduled morning run: today's mission for every recently active, trackable student. */
export async function runDailyAgent(maxStudents = 500): Promise<Record<EnsureOutcome | "failed", number>> {
  const db = getSupabaseAdminServer();
  const since = new Date(Date.now() - 14 * 86_400_000).toISOString();
  const { data: active } = await db.from("attempts").select("student_id").gte("started_at", since).limit(5000);
  const students = [...new Set((active ?? []).map((a) => a.student_id as string))].slice(0, maxStudents);
  const counts = { exists: 0, created: 0, not_tracked: 0, no_questions: 0, failed: 0 };
  if (students.length === 0) return counts;
  const shared = await loadShared(db);
  for (const id of students) {
    try {
      counts[await ensureTodayMission(id, shared, db)]++;
    } catch (e) {
      counts.failed++;
      await logEvent(db, id, "study", "failed", { message: (e as Error).message.slice(0, 200) });
    }
  }
  await logEvent(db, null, "study", "daily_run", counts);
  return counts;
}

/** What the council carried from the last day it ran (make-up owed to the goal, days a mock was moved). */
async function councilMemory(db: SupabaseClient, studentId: string, today: string): Promise<CouncilMemory> {
  const { data } = await db.from("agent_events").select("detail").eq("student_id", studentId).eq("agent", "council").eq("action", "day").order("created_at", { ascending: false }).limit(1).maybeSingle();
  const d = data?.detail as { day?: string; memory?: CouncilMemory } | null;
  return d?.memory && d.day && d.day < today ? { ...EMPTY_MEMORY, ...d.memory } : EMPTY_MEMORY;
}
