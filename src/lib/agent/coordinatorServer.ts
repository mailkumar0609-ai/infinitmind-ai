import "server-only";
import { z } from "zod";
import type { SupabaseClient } from "@supabase/supabase-js";
import { getSupabaseAdminServer } from "@/lib/supabaseServer";
import { llmConfigured } from "@/lib/llm";
import { budgetedLLM } from "@/lib/llmBudget";
import { runAgent, type AgentTool } from "@/lib/agents/agentLoop";
import { matchChapters } from "@/lib/agents/studyTools";
import {
  addDays,
  checkAdjustment,
  intentFromMessage,
  detectEvents,
  rulesResponse,
  trialArm,
  trialName,
  type ActiveAdjustment,
  type CheckedAdjustment,
  type CoordinatorEvent,
  type EventHit,
  type Facts,
  type Proposal,
} from "@/lib/agents/coordinator";
import { comebackDays, indiaDate, type PastMission } from "@/lib/agents/studyAgent";
import { goalFor, mockRulesFor, planFocusFor } from "./goal";
import { getWellbeingNudge } from "@/lib/wellbeingServer";
import { COORDINATOR as C } from "@/config/coordinator";
import type { MarkingResult } from "@/lib/types";

/**
 * Server side of the AI coordinator (src/lib/agents/coordinator.ts). Reads ONE student's facts from the other agents
 * with the service role (always filtered by student id), runs the model with bounded tools, and saves what it decided:
 * plan_adjustments (active or pending) and a coordinator_messages row the student reads on Today.
 *   coordinateAfterTest()  after a submitted test (proactive, model when configured, one run a day)
 *   coordinateDaily()      inside the 06:00 mission job (rules only: missed days, missed checkpoint, burnout warning)
 *   messageCoordinator()   the student writes ("school exams 10–15 Nov", "I was ill") — model, else a plain reply
 */

const FULL_MOCK = 180;
const RECENT_DAYS = 4;

async function loadFacts(db: SupabaseClient, studentId: string, now: Date) {
  const today = indiaDate(now);
  const [goal, mocks, missions, recent, wellbeing] = await Promise.all([
    goalFor(studentId, now, db).catch(() => null),
    db
      .from("attempts")
      .select("submitted_at, result, tests!inner(kind)")
      .eq("student_id", studentId)
      .eq("tests.kind", "mock")
      .not("result", "is", null)
      .order("submitted_at", { ascending: false })
      .limit(4),
    db.from("daily_missions").select("mission_date, status").eq("student_id", studentId).gte("mission_date", addDays(today, -14)),
    // handled recently = a message, or a trial (a held-out event must not fire again and get the change a day later)
    db
      .from("agent_events")
      .select("detail")
      .eq("student_id", studentId)
      .eq("agent", "coordinator")
      .eq("action", "trial")
      .gte("created_at", new Date(now.getTime() - RECENT_DAYS * 86_400_000).toISOString()),
    getWellbeingNudge(studentId, now, db).catch(() => "none" as const),
  ]);
  const full = (mocks.data ?? [])
    .map((a) => ({ date: indiaDate(new Date(a.submitted_at as string)), r: a.result as MarkingResult }))
    .filter((m) => m.r.questions.length >= FULL_MOCK);
  const rm = goal?.roadmap ?? null;
  const passed = (rm?.checkpoints ?? []).filter((c) => c.state === "missed" && c.date >= addDays(today, -3));
  const facts: Facts = {
    today,
    lastMock: full[0] ? { date: full[0].date, score: full[0].r.total.score } : null,
    previousMock: full[1] ? full[1].r.total.score : null,
    lineToday: rm && goal?.projected !== null && goal?.projected !== undefined ? goal.projected - rm.vsLine : null,
    target: goal?.target ?? null,
    projected: goal?.projected ?? null,
    reachable: goal?.reachable ?? null,
    missedDays: comebackDays(
      (missions.data ?? []).map((m) => ({ date: m.mission_date as string, kind: "focus" as const, status: m.status as PastMission["status"], focusIds: [] })),
      today,
    ),
    missedCheckpoint: passed.at(-1) ? { date: passed.at(-1)!.date, score: passed.at(-1)!.score, had: passed.at(-1)!.had } : null,
    wellbeing: typeof wellbeing === "string" ? wellbeing : "none",
    goalStatus: goal?.status ?? null,
    recentEvents: (recent.data ?? []).map((r) => (r.detail as { event?: CoordinatorEvent } | null)?.event).filter((e): e is CoordinatorEvent => !!e),
  };
  return { facts, goal, lastMock: full[0]?.r ?? null };
}

/** Adjustments the mission job applies today (active, not over). */
export async function activeAdjustments(db: SupabaseClient, studentId: string, today: string): Promise<ActiveAdjustment[]> {
  const { data } = await db.from("plan_adjustments").select("kind, params, starts_on, ends_on").eq("student_id", studentId).eq("status", "active").gte("ends_on", today);
  return (data ?? []).map((a) => ({ kind: a.kind, params: (a.params as Record<string, unknown>) ?? {}, startsOn: a.starts_on as string, endsOn: a.ends_on as string }));
}

async function chapterCatalogue(db: SupabaseClient) {
  const { data } = await db.from("chapters").select("id, name_en, subject_id").eq("in_current_syllabus", true);
  return (data ?? []).map((c) => ({ chapterId: c.id as string, nameEn: c.name_en as string, name: c.name_en as string, subject: c.subject_id as string, available: 1 }));
}

async function save(db: SupabaseClient, studentId: string, event: CoordinatorEvent, msg: { body?: string; msgKey?: string; vars?: Record<string, unknown> }, adj: CheckedAdjustment[], by: "coordinator" | "rules", studentText?: string) {
  let ids: string[] = [];
  if (adj.length) {
    // one active change of a kind at a time: a new one replaces the old
    for (const k of new Set(adj.filter((a) => a.status === "active").map((a) => a.kind))) {
      await db.from("plan_adjustments").update({ status: "undone", decided_at: new Date().toISOString() }).eq("student_id", studentId).eq("kind", k).eq("status", "active");
    }
    const { data } = await db
      .from("plan_adjustments")
      .insert(adj.map((a) => ({ student_id: studentId, kind: a.kind, params: a.params, reason: a.reason, status: a.status, starts_on: a.startsOn, ends_on: a.endsOn, created_by: by })))
      .select("id");
    ids = (data ?? []).map((r) => r.id as string);
  }
  await db.from("coordinator_messages").insert({ student_id: studentId, event, body: msg.body ?? null, msg_key: msg.msgKey ?? null, vars: msg.vars ?? {}, student_text: studentText ?? null, adjustment_ids: ids });
  await db.from("agent_events").insert({ student_id: studentId, agent: "coordinator", action: event, detail: { by, changes: adj.map((a) => ({ kind: a.kind, status: a.status, params: a.params })) } });
}

function fromRules(hit: EventHit, weak: string[], suggested: number | null, today: string, known: Set<string>) {
  const r = rulesResponse(hit, weak, suggested);
  const adj = r.proposals.map((p) => checkAdjustment(p, today, known)).filter((a): a is CheckedAdjustment => !("error" in a));
  return { r, adj };
}

const SYSTEM = `You are the coordinator of a team of study agents in a NEET UG preparation app. The other agents already plan each day
(Goal Agent, plan, Study Agent, Mock Analyst, wellbeing). You step in when something changes: a mock far from the plan, missed days,
a missed checkpoint, a burnout warning, or the student telling you something (exams at school, illness, a bad week).
Steps: call get_situation first. If a test just ended, call get_last_test. Then decide whether the plan should change.
You can only change the plan with propose_change, and only with these changes:
- light_days (1–${C.lightDaysMax} days of ${C.lightMissionSize}-question missions) and focus_chapters (1–${C.focusChaptersMax} chapter ids that lead the missions for up to ${C.focusDaysMax} days) start at once; the student can undo them.
- pause (1–${C.pauseDaysMax} days of short revision, no mocks; give why: school_exams, illness or other), extra_mock (a date within ${C.extraMockWithinDays} days) and change_target wait for the student to accept.
Use a start date (starts, YYYY-MM-DD) when the student names when something begins. Propose at most 3 changes; often one is enough, and none is fine.
Rules: never invent scores, ranks or dates; use only numbers the tools gave you. Use chapter ids only from the tools. Say "high-probability topics",
never "questions that will come". Be warm and direct, like a good mentor, not a salesman. Never promise a score.
Then answer the student in at most 5 short sentences: what you noticed, what you changed or suggest, and what they should do next.`;

/** Runs the model with the coordinator's tools; returns null when it could not finish (the caller falls back to rules). */
async function runModel(db: SupabaseClient, studentId: string, task: string, lang: "en" | "hi", ctx: Awaited<ReturnType<typeof loadFacts>>, today: string) {
  const catalogue = await chapterCatalogue(db);
  const known = new Set(catalogue.map((c) => c.chapterId));
  const names = new Map(catalogue.map((c) => [c.chapterId, c.nameEn]));
  const proposals: CheckedAdjustment[] = [];
  const focus = await planFocusFor(studentId, ctx.goal, db).catch(() => null);
  const json = (v: unknown) => JSON.stringify(v);
  const proposalSchema = z
    .object({
      kind: z.enum(["light_days", "focus_chapters", "extra_mock", "pause", "change_target"]),
      days: z.number().int().optional(),
      date: z.string().optional(),
      target: z.number().int().optional(),
      chapterIds: z.array(z.string()).max(5).optional(),
      why: z.enum(["school_exams", "illness", "other"]).optional(),
      starts: z.string().optional(),
      reason: z.string().min(3).max(300),
    })
    .strict();
  const tools: AgentTool[] = [
    {
      def: {
        name: "get_situation",
        description: "The student's plan and state now: target, predicted score, the plan line today, checkpoints, weak chapters this month, the course chapters now, missed days, wellbeing, changes already active or waiting, days to the exam.",
        inputSchema: { type: "object", properties: {}, additionalProperties: false },
      },
      async run() {
        const f = ctx.facts;
        const g = ctx.goal;
        const { data: open } = await db.from("plan_adjustments").select("kind, params, status, starts_on, ends_on").eq("student_id", studentId).in("status", ["active", "pending"]).gte("ends_on", today);
        return json({
          today,
          target: f.target,
          predictedScore: f.projected,
          reachableAtStrongPace: f.reachable,
          planLineToday: f.lineToday,
          goalStatus: f.goalStatus,
          marksNeededPerWeek: g?.perWeek ?? null,
          nextCheckpoints: (g?.roadmap?.checkpoints ?? []).filter((c) => c.state === "next" || c.state === "future" || c.state === "exam").slice(0, 3),
          missedCheckpoint: f.missedCheckpoint,
          weakChaptersThisMonth: (focus?.fix ?? []).map((id) => ({ chapterId: id, name: names.get(id) ?? id })),
          courseChaptersNow: (focus?.learn ?? []).map((id) => ({ chapterId: id, name: names.get(id) ?? id })),
          missedDaysInARow: f.missedDays,
          wellbeing: f.wellbeing,
          lastFullMock: f.lastMock,
          previousFullMock: f.previousMock,
          missionSize: g?.missionSize ?? null,
          mockEveryDays: g?.mockEveryDays ?? null,
          changesActiveOrWaiting: open ?? [],
        });
      },
    },
    {
      def: {
        name: "get_last_test",
        description: "The latest full mock: score, right / wrong / skipped per subject, the chapters where it lost the most marks, and the exam rules the Mock Analyst wrote from the student's mocks.",
        inputSchema: { type: "object", properties: {}, additionalProperties: false },
      },
      async run() {
        const r = ctx.lastMock;
        if (!r) return json({ lastMock: null });
        const per = new Map<string, { right: number; wrong: number; skipped: number }>();
        const lost = new Map<string, number>();
        for (const q of r.questions) {
          const s = per.get(q.subject) ?? { right: 0, wrong: 0, skipped: 0 };
          if (q.outcome === "correct") s.right++;
          else if (q.outcome === "wrong") s.wrong++;
          else if (q.outcome === "unattempted") s.skipped++;
          per.set(q.subject, s);
          if (q.chapterId && (q.outcome === "wrong" || q.outcome === "unattempted")) lost.set(q.chapterId, (lost.get(q.chapterId) ?? 0) + (q.outcome === "wrong" ? 5 : 4));
        }
        const rules = await mockRulesFor(studentId, db).catch(() => []);
        return json({
          score: r.total.score,
          max: r.total.maxScore,
          bySubject: Object.fromEntries(per),
          chaptersLostMost: [...lost].sort((a, b) => b[1] - a[1]).slice(0, 6).map(([id, m]) => ({ chapterId: id, name: names.get(id) ?? id, marksLost: m })),
          examRules: rules,
        });
      },
    },
    {
      def: {
        name: "find_chapters",
        description: "Find chapters by topic words (for example 'optics', 'genetics') when the student names a topic. Returns chapter ids.",
        inputSchema: { type: "object", properties: { topic: { type: "string", maxLength: 80 } }, required: ["topic"], additionalProperties: false },
      },
      async run(input) {
        const { topic } = z.object({ topic: z.string().min(3).max(80) }).strict().parse(input);
        return json({ chapters: matchChapters(topic, catalogue).map((c) => ({ chapterId: c.chapterId, name: c.nameEn, subject: c.subject })) });
      },
    },
    {
      def: {
        name: "propose_change",
        description:
          "Change the student's plan within the allowed limits. kind: light_days {days}, focus_chapters {chapterIds, days}, pause {days, why}, extra_mock {date}, change_target {target}. " +
          "Optional starts (YYYY-MM-DD) for a later start. Always give a short reason the student will read. Returns whether it started at once or waits for the student.",
        inputSchema: {
          type: "object",
          properties: {
            kind: { type: "string", enum: ["light_days", "focus_chapters", "extra_mock", "pause", "change_target"] },
            days: { type: "integer" },
            date: { type: "string" },
            target: { type: "integer" },
            chapterIds: { type: "array", items: { type: "string" }, maxItems: 5 },
            why: { type: "string", enum: ["school_exams", "illness", "other"] },
            starts: { type: "string" },
            reason: { type: "string", maxLength: 300, description: "One short sentence for the student, e.g. \"Your school exams come first; NEET stays alive with short revision.\"" },
          },
          required: ["kind", "reason"],
          additionalProperties: false,
        },
      },
      async run(input) {
        if (proposals.length >= 3) throw new Error("At most 3 changes in one go.");
        const p = proposalSchema.parse(input);
        const checked = checkAdjustment(p as Proposal, today, known, p.starts);
        if ("error" in checked) throw new Error(checked.error);
        proposals.push(checked);
        return json({ saved: true, status: checked.status === "active" ? "started (student can undo)" : "waiting for the student to accept", from: checked.startsOn, to: checked.endsOn });
      },
    },
  ];
  const run = await runAgent({
    llm: budgetedLLM("coordinator", db),
    system: `${SYSTEM}\n${lang === "hi" ? "Reply in simple Hindi (Devanagari); keep scientific terms in English." : "Reply in simple English."}`,
    task: task.slice(0, 900),
    tools,
    limits: { maxSteps: 6, maxToolCalls: 8 },
  });
  if (run.stop !== "done" || !run.answer) return null;
  return { answer: run.answer.slice(0, 1200), proposals };
}

async function langOf(db: SupabaseClient, studentId: string): Promise<"en" | "hi"> {
  const { data } = await db.from("profiles").select("preferred_language").eq("id", studentId).maybeSingle();
  return data?.preferred_language === "hi" ? "hi" : "en";
}

async function handle(db: SupabaseClient, studentId: string, hit: EventHit, now: Date, useModel: boolean, ctx?: Awaited<ReturnType<typeof loadFacts>>) {
  const today = indiaDate(now);
  const c = ctx ?? (await loadFacts(db, studentId, now));
  const focus = await planFocusFor(studentId, c.goal, db).catch(() => null);
  const suggested = c.goal?.reachable ? Math.floor(c.goal.reachable / 10) * 10 : null;
  const known = new Set((await chapterCatalogue(db)).map((x) => x.chapterId));
  // Evidence: the same weak chapters are recorded for every arm, so the weekly analysis measures both groups alike.
  const { data: stop } = await db.from("experiment_state").select("winner").eq("name", trialName(hit.event)).maybeSingle();
  const arm = trialArm(studentId, hit.event, today, stop?.winner === "off");
  const trial = { event: hit.event, arm, day: today, chapters: (focus?.fix ?? []).slice(0, C.focusChaptersMax), lastMock: c.facts.lastMock, projected: c.facts.projected };
  await db.from("agent_events").insert({ student_id: studentId, agent: "coordinator", action: "trial", detail: trial });
  if (arm === "holdout" || arm === "off") return; // the normal plan continues; no extra change, no message
  if (useModel && llmConfigured()) {
    const task = `Event: ${hit.event} ${JSON.stringify(hit.vars)}. Look at the situation and decide what to change, if anything.`;
    const out = await runModel(db, studentId, task, await langOf(db, studentId), c, today).catch(() => null);
    if (out) return save(db, studentId, hit.event, { body: out.answer }, out.proposals, "coordinator");
  }
  const { r, adj } = fromRules(hit, focus?.fix ?? [], suggested, today, known);
  return save(db, studentId, hit.event, { msgKey: r.msgKey, vars: r.vars }, adj, "rules");
}

/** After a submitted test: a mock far from the plan (or other events) → one proactive coordinator run a day. */
export async function coordinateAfterTest(studentId: string, now = new Date(), db: SupabaseClient = getSupabaseAdminServer()): Promise<void> {
  const ctx = await loadFacts(db, studentId, now);
  const hit = detectEvents(ctx.facts)[0];
  if (!hit) return;
  const { count } = await db
    .from("coordinator_messages")
    .select("id", { count: "exact", head: true })
    .eq("student_id", studentId)
    .neq("event", "student_message")
    .gte("created_at", new Date(`${indiaDate(now)}T00:00:00+05:30`).toISOString());
  if ((count ?? 0) >= C.proactivePerDay) return;
  await handle(db, studentId, hit, now, true, ctx);
}

/** In the 06:00 mission job, before today's mission: missed days, a missed checkpoint, burnout vs push (rules only). */
export async function coordinateDaily(studentId: string, now = new Date(), db: SupabaseClient = getSupabaseAdminServer()): Promise<void> {
  const ctx = await loadFacts(db, studentId, now);
  const hit = detectEvents(ctx.facts).find((h) => h.event !== "mock_below_plan" && h.event !== "mock_above_plan");
  if (hit) await handle(db, studentId, hit, now, false, ctx);
}

export type CoordinatorReply = { status: "ok" | "off" | "busy" | "invalid" };

/** The student tells the coordinator something; the model reads the situation and may change the plan. */
export async function messageCoordinator(studentId: string, text: string, now = new Date(), db: SupabaseClient = getSupabaseAdminServer()): Promise<CoordinatorReply> {
  const msg = text.replace(/\s+/g, " ").trim();
  if (msg.length < 3 || msg.length > 500) return { status: "invalid" };
  // without the AI (off, busy, out of quota) the common situations are still handled by rules
  const byRules = async (fallback: "coHeardOff" | "coBusy"): Promise<CoordinatorReply> => {
    const intent = intentFromMessage(msg);
    if (!intent) {
      await save(db, studentId, "student_message", { msgKey: fallback }, [], "rules", msg);
      return { status: fallback === "coBusy" ? "busy" : "off" };
    }
    const today = indiaDate(now);
    const adj = intent.proposals.map((p) => checkAdjustment(p, today, new Set())).filter((x): x is CheckedAdjustment => !("error" in x));
    await save(db, studentId, "student_message", { msgKey: intent.msgKey }, adj, "rules", msg);
    return { status: "ok" };
  };
  if (!llmConfigured()) return byRules("coHeardOff");
  const ctx = await loadFacts(db, studentId, now);
  const out = await runModel(db, studentId, `The student says: "${msg}"`, await langOf(db, studentId), ctx, indiaDate(now)).catch(() => null);
  if (!out) return byRules("coBusy");
  await save(db, studentId, "student_message", { body: out.answer }, out.proposals, "coordinator", msg);
  await db.from("agent_events").insert({ student_id: studentId, agent: "coordinator", action: "trial", detail: { event: "student_message", arm: "always", day: indiaDate(now), chapters: [], kinds: out.proposals.map((p) => p.kind), projected: ctx.facts.projected } });
  return { status: "ok" };
}

/** The student accepts, declines or undoes a change (only their own). A new target is written to their profile. */
export async function decideAdjustment(studentId: string, id: string, action: "accept" | "decline" | "undo", db: SupabaseClient = getSupabaseAdminServer()): Promise<boolean> {
  const { data: a } = await db.from("plan_adjustments").select("id, kind, params, status").eq("id", id).eq("student_id", studentId).maybeSingle();
  if (!a) return false;
  const at = new Date().toISOString();
  if (action === "accept" && a.status === "pending") {
    if (a.kind === "change_target") {
      const t = Number((a.params as { target?: number }).target);
      if (!Number.isFinite(t) || t < C.targetMin || t > C.targetMax) return false;
      await db.from("profiles").update({ target_score: t }).eq("id", studentId);
      await db.from("plan_adjustments").update({ status: "done", decided_at: at }).eq("id", id);
    } else {
      await db.from("plan_adjustments").update({ status: "undone", decided_at: at }).eq("student_id", studentId).eq("kind", a.kind).eq("status", "active");
      await db.from("plan_adjustments").update({ status: "active", decided_at: at }).eq("id", id);
    }
  } else if (action === "decline" && a.status === "pending") {
    await db.from("plan_adjustments").update({ status: "declined", decided_at: at }).eq("id", id);
  } else if (action === "undo" && a.status === "active") {
    await db.from("plan_adjustments").update({ status: "undone", decided_at: at }).eq("id", id);
  } else return false;
  await db.from("agent_events").insert({ student_id: studentId, agent: "coordinator", action: `student_${action}`, detail: { kind: a.kind } });
  return true;
}

export interface CoordinatorView {
  messages: { id: string; event: string; body: string | null; msgKey: string | null; vars: Record<string, string | number>; studentText: string | null; createdAt: string; adjustmentIds: string[] }[];
  adjustments: { id: string; kind: string; params: Record<string, unknown>; reason: string; status: string; startsOn: string; endsOn: string }[];
  /** Names of the chapters in focus changes. */
  chapterNames: Record<string, string>;
}

/** What Today shows: the last few messages and the changes still open (active or waiting). */
export async function coordinatorView(studentId: string, now = new Date(), db: SupabaseClient = getSupabaseAdminServer()): Promise<CoordinatorView> {
  const today = indiaDate(now);
  const [m, a] = await Promise.all([
    db.from("coordinator_messages").select("id, event, body, msg_key, vars, student_text, created_at, adjustment_ids").eq("student_id", studentId).order("created_at", { ascending: false }).limit(4),
    db.from("plan_adjustments").select("id, kind, params, reason, status, starts_on, ends_on").eq("student_id", studentId).in("status", ["active", "pending"]).gte("ends_on", today).order("created_at", { ascending: false }),
  ]);
  const ids = [...new Set((a.data ?? []).flatMap((r) => ((r.params as { chapterIds?: string[] })?.chapterIds ?? []).map(String)))];
  const { data: ch } = ids.length ? await db.from("chapters").select("id, name_en, name_hi").in("id", ids) : { data: [] as { id: string; name_en: string; name_hi: string | null }[] };
  const { data: prof } = await db.from("profiles").select("preferred_language").eq("id", studentId).maybeSingle();
  const hi = prof?.preferred_language === "hi";
  return {
    chapterNames: Object.fromEntries((ch ?? []).map((c) => [c.id as string, ((hi && c.name_hi) || c.name_en) as string])),
    messages: (m.data ?? []).map((r) => ({
      id: r.id as string,
      event: r.event as string,
      body: (r.body as string | null) ?? null,
      msgKey: (r.msg_key as string | null) ?? null,
      vars: (r.vars as Record<string, string | number>) ?? {},
      studentText: (r.student_text as string | null) ?? null,
      createdAt: r.created_at as string,
      adjustmentIds: (r.adjustment_ids as string[]) ?? [],
    })),
    adjustments: (a.data ?? []).map((r) => ({ id: r.id as string, kind: r.kind as string, params: (r.params as Record<string, unknown>) ?? {}, reason: r.reason as string, status: r.status as string, startsOn: r.starts_on as string, endsOn: r.ends_on as string })),
  };
}
