/**
 * AI coordinator — the agent above the other agents. It watches for events that the daily plan alone does not handle,
 * decides how the plan should change, and talks to the student about it.
 *
 *   detectEvents()    facts from the other agents (score predictor, Goal Agent roadmap, Mock Analyst, wellbeing,
 *                     missions) → events, most important first: a mock well below / above the plan line, missed days,
 *                     a missed checkpoint, a burnout warning while the goal pushes harder, or a student message
 *   checkAdjustment() every change the model (or the rules) proposes is checked here against config/coordinator.ts;
 *                     anything outside the bounds is refused with a reason the model can read
 *   rulesResponse()   the same bounded changes chosen by fixed rules, used when no model is configured or it fails
 *   applyToState()    before the Study Agent decides: focus chapters lead the mission
 *   applyToDecision() after it decides: light days and pauses shorten the mission (and skip mocks), an extra mock day
 *                     becomes a mock
 * The coordinator never marks, never changes answer keys and never invents scores (CLAUDE.md rules 2 and 5).
 */
import { createHash } from "node:crypto";
import { COORDINATOR as C } from "@/config/coordinator";

export type CoordinatorEvent = "mock_below_plan" | "mock_above_plan" | "missed_days" | "checkpoint_missed" | "burnout_conflict" | "student_message";
export type AdjustmentKind = "light_days" | "focus_chapters" | "extra_mock" | "pause" | "change_target";

export interface Facts {
  today: string;
  /** The latest full mock (out of 720) and the one before it. */
  lastMock: { date: string; score: number } | null;
  previousMock: number | null;
  /** The plan line today (Goal roadmap: predicted − vsLine); null without a target. */
  lineToday: number | null;
  target: number | null;
  projected: number | null;
  reachable: number | null;
  missedDays: number;
  /** A checkpoint that passed in the last 3 days and was missed. */
  missedCheckpoint: { date: string; score: number; had: number | null } | null;
  /** Wellbeing agent's nudge ("none" = fine) and the Goal Agent's status. */
  wellbeing: string;
  goalStatus: string | null;
  /** Events already handled recently (no repeat within a few days). */
  recentEvents: CoordinatorEvent[];
}

export interface EventHit {
  event: CoordinatorEvent;
  vars: Record<string, string | number>;
}

/** Events, most important first. Each event fires at most once while it is in `recentEvents`. */
export function detectEvents(f: Facts): EventHit[] {
  const out: EventHit[] = [];
  const fresh = (e: CoordinatorEvent) => !f.recentEvents.includes(e);
  const mockToday = f.lastMock && f.lastMock.date >= addDays(f.today, -1);
  if (mockToday && f.lastMock) {
    const below = f.lineToday !== null ? f.lineToday - f.lastMock.score : null;
    const drop = f.previousMock !== null ? f.previousMock - f.lastMock.score : null;
    if ((below !== null && below >= C.mockBelowLine) || (drop !== null && drop >= C.mockDrop)) {
      if (fresh("mock_below_plan")) out.push({ event: "mock_below_plan", vars: { s: f.lastMock.score, line: f.lineToday ?? 0, drop: drop ?? 0 } });
    } else if (f.lineToday !== null && f.lastMock.score - f.lineToday >= C.mockAboveLine && fresh("mock_above_plan")) {
      out.push({ event: "mock_above_plan", vars: { s: f.lastMock.score, line: f.lineToday } });
    }
  }
  if (f.wellbeing !== "none" && (f.goalStatus === "stretch" || f.goalStatus === "behind") && fresh("burnout_conflict")) out.push({ event: "burnout_conflict", vars: {} });
  if (f.missedDays >= C.missedDays && fresh("missed_days")) out.push({ event: "missed_days", vars: { n: f.missedDays } });
  if (f.missedCheckpoint && fresh("checkpoint_missed")) out.push({ event: "checkpoint_missed", vars: { score: f.missedCheckpoint.score, had: f.missedCheckpoint.had ?? 0 } });
  return out;
}

export interface Proposal {
  kind: AdjustmentKind;
  /** light_days / pause / focus_chapters: days; extra_mock: date; change_target: target; focus_chapters: chapterIds. */
  days?: number;
  date?: string;
  target?: number;
  chapterIds?: string[];
  /** pause: why (school exams, illness, other). */
  why?: "school_exams" | "illness" | "other";
  reason: string;
}

export interface CheckedAdjustment {
  kind: AdjustmentKind;
  params: Record<string, unknown>;
  reason: string;
  status: "active" | "pending";
  startsOn: string;
  endsOn: string;
}

export function addDays(date: string, n: number): string {
  return new Date(Date.parse(`${date}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
}
const isDate = (s: unknown): s is string => typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s));

/**
 * Checks one proposal against the limits. Returns the adjustment to save, or an error the model can act on.
 * `knownChapters`: chapter ids that exist in the syllabus; `starts`: when it starts (today, or a date the student named).
 */
export function checkAdjustment(p: Proposal, today: string, knownChapters: Set<string>, starts?: string): CheckedAdjustment | { error: string } {
  const reason = String(p.reason ?? "").trim().slice(0, 300);
  // a sentence for the student, not a code word like "school_exams"
  if (!/\s/.test(reason) || /^[a-z_]+$/.test(reason)) return { error: "reason must be one short sentence the student will read (not a code word)." };
  const from = starts && isDate(starts) && starts >= today && starts <= addDays(today, 30) ? starts : today;
  const auto = (C.autoApply as readonly string[]).includes(p.kind);
  const days = (max: number) => {
    const n = Math.round(Number(p.days));
    return Number.isFinite(n) && n >= 1 && n <= max ? n : null;
  };
  switch (p.kind) {
    case "light_days": {
      const n = days(C.lightDaysMax);
      if (n === null) return { error: `light_days needs days from 1 to ${C.lightDaysMax}.` };
      return { kind: p.kind, params: { days: n, size: C.lightMissionSize }, reason, status: auto ? "active" : "pending", startsOn: from, endsOn: addDays(from, n - 1) };
    }
    case "pause": {
      const n = days(C.pauseDaysMax);
      if (n === null) return { error: `pause needs days from 1 to ${C.pauseDaysMax}.` };
      const why = p.why === "school_exams" || p.why === "illness" ? p.why : "other";
      return { kind: p.kind, params: { days: n, size: C.pauseMissionSize, why }, reason, status: "pending", startsOn: from, endsOn: addDays(from, n - 1) };
    }
    case "focus_chapters": {
      const ids = [...new Set((p.chapterIds ?? []).map(String))];
      if (ids.length === 0 || ids.length > C.focusChaptersMax) return { error: `focus_chapters needs 1 to ${C.focusChaptersMax} chapter ids.` };
      const unknown = ids.filter((id) => !knownChapters.has(id));
      if (unknown.length) return { error: `Unknown chapter ids: ${unknown.join(", ")}. Use ids from the tools.` };
      const n = days(C.focusDaysMax) ?? C.focusDaysMax;
      return { kind: p.kind, params: { chapterIds: ids, days: n }, reason, status: auto ? "active" : "pending", startsOn: from, endsOn: addDays(from, n - 1) };
    }
    case "extra_mock": {
      const d = isDate(p.date) ? p.date : null;
      if (!d || d <= today || d > addDays(today, C.extraMockWithinDays)) return { error: `extra_mock needs a date after today and within ${C.extraMockWithinDays} days (YYYY-MM-DD).` };
      return { kind: p.kind, params: { date: d }, reason, status: "pending", startsOn: d, endsOn: d };
    }
    case "change_target": {
      const t = Math.round(Number(p.target));
      if (!Number.isFinite(t) || t < C.targetMin || t > C.targetMax) return { error: `change_target needs a target from ${C.targetMin} to ${C.targetMax}.` };
      return { kind: p.kind, params: { target: t }, reason, status: "pending", startsOn: today, endsOn: today };
    }
    default:
      return { error: "Unknown change. Use light_days, focus_chapters, extra_mock, pause or change_target." };
  }
}

/** A message for the student, as a key + values (rendered in their language) — used by the rules and as a fallback. */
export interface RulesResponse {
  msgKey: string;
  vars: Record<string, string | number>;
  proposals: Proposal[];
}

/**
 * Fixed rules for each event: the same bounded changes a model may choose. `weakChapters` = the plan's current weak
 * chapters (blueprint), most marks first; `suggestedTarget` = what is reachable now.
 */
export function rulesResponse(hit: EventHit, weakChapters: string[], suggestedTarget: number | null): RulesResponse {
  const focus = weakChapters.slice(0, C.focusChaptersMax);
  switch (hit.event) {
    case "mock_below_plan":
      return {
        msgKey: "coMockBelow",
        vars: hit.vars,
        proposals: focus.length ? [{ kind: "focus_chapters", chapterIds: focus, days: 7, reason: "The mock lost the most marks here; these lead your missions this week." }] : [],
      };
    case "mock_above_plan":
      return {
        msgKey: "coMockAbove",
        vars: { ...hit.vars, t: suggestedTarget ?? 0 },
        proposals: suggestedTarget ? [{ kind: "change_target", target: suggestedTarget, reason: "Your mock is well above your plan; a higher target keeps you stretching." }] : [],
      };
    case "missed_days":
      return { msgKey: "coMissed", vars: hit.vars, proposals: [{ kind: "light_days", days: 2, reason: "Two short days to get the habit back." }] };
    case "checkpoint_missed":
      return {
        msgKey: "coCheckpoint",
        vars: hit.vars,
        proposals: focus.length ? [{ kind: "focus_chapters", chapterIds: focus, days: 7, reason: "These chapters bring the most marks back towards your plan." }] : [],
      };
    case "burnout_conflict":
      return { msgKey: "coBurnout", vars: hit.vars, proposals: [{ kind: "light_days", days: 2, reason: "Rest now protects the weeks ahead." }] };
    default:
      return { msgKey: "coHeard", vars: {}, proposals: [] };
  }
}

/**
 * When the AI cannot answer (switched off, busy, out of quota), the common things a student tells the coordinator are
 * still understood by these rules, in English, Hindi and Hinglish: illness → a 3-day pause (they accept it), school
 * exams → a 6-day pause (they accept it), away from home → a 3-day pause, tired / stressed → 2 light days at once.
 * Anything else: null (the "try again" reply). Order matters: illness first (a sick student may also mention exams).
 */
export function intentFromMessage(text: string): { msgKey: string; proposals: Proposal[] } | null {
  const t = ` ${text.toLowerCase()} `;
  const has = (re: RegExp) => re.test(t);
  if (has(/\b(ill|sick|fever|unwell|not well|cold|cough|flu|hospital|injur(ed|y)|headache|migraine|vomit|dengue|typhoid|malaria|covid|bimar|bukhar|tabiyat|tabiyat|tabeeyat)\w*|बीमार|बुखार|तबियत|तबीयत|अस्पताल|सर्दी|खांसी/))
    return { msgKey: "coIll", proposals: [{ kind: "pause", days: 3, why: "illness", reason: "Rest comes first; the plan catches up after you are well." }] };
  if (has(/\b(unit tests?|pre-?boards?|class tests?)\b|\b(school|board|half.?yearly|annual|term|practical)\b[^.]{0,30}\b(exams?|tests?|papers?)\b|\b(exams?|tests?) (at|in) school\b|pariksha|परीक्षा|एग्जाम|इम्तिहान/))
    return { msgKey: "coSchool", proposals: [{ kind: "pause", days: 6, why: "school_exams", reason: "School exams first; short revision keeps NEET topics fresh." }] };
  if (has(/\b(travel(l?ing)?|trip|wedding|marriage|shaadi|shadi|function|festival|out of town|going home|village)\b|शादी|यात्रा|त्योहार|गाँव|गांव/))
    return { msgKey: "coAway", proposals: [{ kind: "pause", days: 3, why: "other", reason: "Short revision only while you are away." }] };
  if (has(/\b(tired|exhausted|stress(ed)?|burn(t|ed)? ?out|overwhelmed|anxious|sad|low|demotivated|thak|thaka|thaki)\w*|थक|तनाव|परेशान/))
    return { msgKey: "coTired", proposals: [{ kind: "light_days", days: 2, reason: "Two short days so you can rest and keep the habit." }] };
  return null;
}

/** An adjustment as the mission job reads it. */
export interface ActiveAdjustment {
  kind: AdjustmentKind;
  params: Record<string, unknown>;
  startsOn: string;
  endsOn: string;
}

const covering = (adj: ActiveAdjustment[], today: string) => adj.filter((a) => a.startsOn <= today && a.endsOn >= today);

/** Before the Study Agent decides: focus chapters lead (as the plan's fix list). */
export function applyToState<S extends { plan?: { learn: string[]; fix: string[] } }>(state: S, adj: ActiveAdjustment[], today: string): S {
  const ids = covering(adj, today)
    .filter((a) => a.kind === "focus_chapters")
    .flatMap((a) => (Array.isArray(a.params.chapterIds) ? (a.params.chapterIds as string[]) : []));
  if (!ids.length) return state;
  return { ...state, plan: { learn: state.plan?.learn ?? [], fix: [...new Set([...ids, ...(state.plan?.fix ?? [])])] } };
}

export interface DecisionLike {
  kind: string;
  totalQuestions: number;
  reasons: { key: string; vars?: Record<string, string | number> }[];
}

/** True when a pause covers today: the mission job then treats today as a mock day already done (no mock). */
export function pausesMocks(adj: ActiveAdjustment[], today: string): boolean {
  return covering(adj, today).some((a) => a.kind === "pause");
}

/** After the Study Agent decides: a pause or light day shortens the mission (and moves a mock); an extra mock day is a mock. */
export function applyToDecision<D extends DecisionLike>(d: D, adj: ActiveAdjustment[], today: string, mockSize: number): D {
  const now = covering(adj, today);
  const pause = now.find((a) => a.kind === "pause");
  const light = now.find((a) => a.kind === "light_days");
  const mock = now.find((a) => a.kind === "extra_mock");
  // a pause blocks mocks before the decision (pausesMocks); here it only shortens the mission
  if (pause && d.kind !== "mock") {
    return { ...d, totalQuestions: Math.min(d.totalQuestions, Number(pause.params.size) || C.pauseMissionSize), reasons: [{ key: "rsCoPause", vars: { until: pause.endsOn } }, ...d.reasons] };
  }
  if (mock && d.kind !== "mock") return { ...d, kind: "mock", totalQuestions: mockSize, reasons: [{ key: "rsCoMock" }, ...d.reasons] };
  if (light && d.kind !== "mock") {
    return { ...d, totalQuestions: Math.min(d.totalQuestions, Number(light.params.size) || C.lightMissionSize), reasons: [{ key: "rsCoLight" }, ...d.reasons] };
  }
  return d;
}

/**
 * The comparison group for the evidence (docs/COORDINATOR_EVIDENCE.md). Holdout-eligible events are split by a hash of
 * (student, event, day): reproducible and auditable, unrelated to how the student is doing. "always" = never held out.
 * `stopped`: the weekly analysis found this change hurts (experiment_state winner "off") → no change for anyone.
 */
export function trialArm(studentId: string, event: CoordinatorEvent, day: string, stopped = false): "act" | "holdout" | "always" | "off" {
  if (!(C.holdoutEvents as readonly string[]).includes(event)) return "always";
  if (stopped) return "off";
  const h = createHash("sha256").update(`coordinator:${studentId}:${event}:${day}`).digest().readUInt32BE(0) / 2 ** 32;
  return h < C.holdoutShare ? "holdout" : "act";
}

/** experiment_state name for one holdout event (the weekly analysis writes winner "off" if the change hurts). */
export const trialName = (event: CoordinatorEvent) => `coordinator_${event}`;
