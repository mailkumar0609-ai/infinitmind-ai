/**
 * Study Agent — decides each student's mission for the day, on its own, and explains why.
 *
 * Loop (runs every morning from a scheduled job, or when the student opens the app):
 * All four subjects (Physics, Chemistry, Botany, Zoology) compete for focus by the same priority.
 *
 *   observe  → topic strength (concept_mastery), recent missions, recent mistakes, last Coach report, 2027 forecast
 *   decide   → decideMission(): what kind of day, which concepts, which old mistakes to retry
 *   act      → the server builds the day's test from approved questions (pickForConcepts)
 *   learn    → when the test is submitted, Marker + Coach update mastery; tomorrow's decision uses it
 *
 * Deterministic rules (no LLM), so the plan is explainable and testable:
 *   - no history yet            → "warmup": 15 questions on the top high-probability concepts (a diagnostic)
 *   - 7+ days since a full mock  → "mock": a full 180-question NEET mock (NEET_UG_PATTERN; after the first 6
 *                                  completed missions)
 *   - otherwise                  → 20 questions on the 2 highest-priority concepts (forecast × weakness, not
 *                                  focused in the last 2 days unless very weak) + up to 5 earlier wrong answers
 *                                  brought back for another try (spaced repetition: wrong ≥ 1 day ago and not
 *                                  answered correctly since). 3+ retries make it a "review" day.
 *   - missed yesterday           → a shorter day (15) to get back on track
 * Wording follows CLAUDE.md rule 9 ("high-probability topic").
 */
import { DEFAULT_MASTERY, type ConceptInfo, type DiagnosisSummary, type MasteryState } from "./coach";
import type { Rng } from "./testBuilder";
import { NEET_UG_PATTERN, totalQuestions as paperSize } from "@/config/neetPattern";
import { groupOfChapter, type GoalPlan } from "./goalAgent";
import { chapterStates, rootCause } from "./teacher";

export type MissionKind = "warmup" | "focus" | "review" | "mock";

export const MISSION_SIZE = 20;
export const SHORT_MISSION_SIZE = 15;
export const MOCK_EVERY_DAYS = 7;
export const MISSIONS_BEFORE_FIRST_MOCK = 6;
export const MAX_REVIEW = 5;
/** Old mistakes per mission in the revision phase (last weeks before the exam). */
export const REVISE_MAX_REVIEW = 8;
/** Missed days in a row that make the next mission a short comeback. */
export const COMEBACK_AFTER_DAYS = 3;
export const COMEBACK_SIZE = 10;
export const REVIEW_DAY_THRESHOLD = 3;
export const FOCUS_COOLDOWN_DAYS = 2;
export const VERY_WEAK = 0.3;
export const HIGH_PROBABILITY = 0.7;

export interface Reason {
  key: string;
  vars?: Record<string, string | number>;
}

export interface FocusConcept {
  conceptId: string;
  chapterId: string;
  name: string;
  mastery: number;
  probability: number;
}

export interface PastMission {
  date: string; // YYYY-MM-DD
  kind: MissionKind;
  status: "ready" | "started" | "done" | "expired";
  focusIds: string[];
}

export interface ReviewCandidate {
  questionId: string;
  wrongOn: string; // YYYY-MM-DD
  /** When the spaced schedule says it is due (YYYY-MM-DD). When set, it decides eligibility and order. */
  dueOn?: string;
}

export interface AgentState {
  today: string;
  concepts: ConceptInfo[];
  mastery: Map<string, MasteryState>;
  missions: PastMission[]; // recent, any order
  lastMockDate: string | null;
  reviewCandidates: ReviewCandidate[];
  lastCoach: DiagnosisSummary[] | null;
  /** The Goal Agent's strategy (goalAgent.ts): subject weights, mission size and mock gap. Optional. */
  goal?: Pick<GoalPlan, "subjectWeight" | "missionSize" | "mockEveryDays" | "reasons"> & { phase?: GoalPlan["phase"] };
  /** The full plan's current block (blueprint.ts buildPlan): the course's chapter in each subject and the weak
   * chapters to fix this block. Their concepts are ranked higher so the daily mission follows the plan. */
  plan?: { learn: string[]; fix: string[] };
}

export const PLAN_FIX_BOOST = 2;
export const PLAN_LEARN_BOOST = 1.5;

export interface MissionDecision {
  kind: MissionKind;
  focus: FocusConcept[];
  reviewIds: string[];
  totalQuestions: number;
  reasons: Reason[];
}

export function daysBetween(a: string, b: string): number {
  return Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000);
}

export function addDays(date: string, n: number): string {
  return new Date(Date.parse(`${date}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
}

/** Today's date in India (missions roll over at local midnight, not UTC). */
export function indiaDate(now: Date = new Date()): string {
  return new Date(now.getTime() + 5.5 * 3_600_000).toISOString().slice(0, 10);
}

/** Monday of the India week that contains `now` (weekly mocks run Monday–Sunday, India time). */
export function weekStart(now: Date = new Date()): string {
  const today = indiaDate(now);
  const dow = new Date(`${today}T00:00:00Z`).getUTCDay(); // 0 = Sunday
  return addDays(today, -((dow + 6) % 7));
}

/** Missed mission days in a row, ending yesterday (a day with a mission that was not done). */
export function comebackDays(missions: PastMission[], today: string): number {
  const byDate = new Map(missions.map((m) => [m.date, m.status]));
  let day = addDays(today, -1);
  let n = 0;
  while (byDate.has(day) && byDate.get(day) !== "done") {
    n++;
    day = addDays(day, -1);
  }
  return n;
}

/** Consecutive completed missions ending today or yesterday. */
export function streak(missions: PastMission[], today: string): number {
  const done = new Set(missions.filter((m) => m.status === "done").map((m) => m.date));
  let day = done.has(today) ? today : addDays(today, -1);
  let n = 0;
  while (done.has(day)) {
    n++;
    day = addDays(day, -1);
  }
  return n;
}

const pct = (x: number) => Math.round(x * 100);

function rankConcepts(s: AgentState): FocusConcept[] {
  const lastFocused = new Map<string, string>();
  for (const m of s.missions) for (const id of m.focusIds) if ((lastFocused.get(id) ?? "") < m.date) lastFocused.set(id, m.date);
  return s.concepts
    .map((c) => {
      const mastery = s.mastery.get(c.id)?.mastery ?? DEFAULT_MASTERY;
      const boost = s.plan?.fix.includes(c.chapterId) ? PLAN_FIX_BOOST : s.plan?.learn.includes(c.chapterId) ? PLAN_LEARN_BOOST : 1;
      return { conceptId: c.id, chapterId: c.chapterId, name: c.name, mastery, probability: c.probability, priority: c.probability * (1 - mastery) * (s.goal?.subjectWeight[groupOfChapter(c.chapterId) ?? "biology"] ?? 1) * boost };
    })
    .filter((c) => c.priority > 0)
    .filter((c) => {
      const last = lastFocused.get(c.conceptId);
      return !last || daysBetween(last, s.today) > FOCUS_COOLDOWN_DAYS || c.mastery < VERY_WEAK;
    })
    .sort((a, b) => b.priority - a.priority || a.conceptId.localeCompare(b.conceptId))
    .map(({ priority: _p, ...c }) => c);
}

/** Pick n concepts, preferring different chapters. */
function pickDistinct(ranked: FocusConcept[], n: number): FocusConcept[] {
  const out: FocusConcept[] = [];
  const chapters = new Set<string>();
  for (const c of ranked) {
    if (out.length >= n) break;
    if (!chapters.has(c.chapterId)) {
      out.push(c);
      chapters.add(c.chapterId);
    }
  }
  for (const c of ranked) {
    if (out.length >= n) break;
    if (!out.includes(c)) out.push(c);
  }
  return out;
}

export function decideMission(s: AgentState): MissionDecision {
  const reasons: Reason[] = [];
  const hasHistory = [...s.mastery.values()].some((m) => m.attempts > 0);
  const yesterday = s.missions.find((m) => m.date === addDays(s.today, -1));
  const missedYesterday = !!yesterday && yesterday.status !== "done";
  const doneCount = s.missions.filter((m) => m.status === "done").length;
  const ranked = rankConcepts(s);

  if (!hasHistory) {
    const focus = pickDistinct(ranked, 3);
    reasons.push({ key: "rsWarmup" });
    return { kind: "warmup", focus, reviewIds: [], totalQuestions: SHORT_MISSION_SIZE, reasons };
  }

  const mockDue = s.lastMockDate
    ? daysBetween(s.lastMockDate, s.today) >= (s.goal?.mockEveryDays ?? MOCK_EVERY_DAYS)
    : doneCount >= MISSIONS_BEFORE_FIRST_MOCK;
  if (mockDue && !missedYesterday) {
    reasons.push(...(s.goal?.reasons ?? []));
    reasons.push({ key: s.lastMockDate ? "rsMockDue" : "rsFirstMock", vars: { d: s.lastMockDate ? daysBetween(s.lastMockDate, s.today) : 0 } });
    return { kind: "mock", focus: [], reviewIds: [], totalQuestions: paperSize(NEET_UG_PATTERN), reasons };
  }

  const missed = comebackDays(s.missions, s.today);
  const comeback = missed >= COMEBACK_AFTER_DAYS;
  const total = comeback ? COMEBACK_SIZE : missedYesterday ? SHORT_MISSION_SIZE : (s.goal?.missionSize ?? MISSION_SIZE);
  if (!comeback) reasons.push(...(s.goal?.reasons ?? []));
  if (comeback) reasons.push({ key: "rsComeback", vars: { n: missed } });
  else if (missedYesterday) reasons.push({ key: "rsWelcomeBack" });
  const revise = s.goal?.phase === "revise";

  const reviewIds = s.reviewCandidates
    .filter((r) => (r.dueOn ? r.dueOn <= s.today : daysBetween(r.wrongOn, s.today) >= 1))
    .sort((a, b) => (a.dueOn ?? a.wrongOn).localeCompare(b.dueOn ?? b.wrongOn) || a.questionId.localeCompare(b.questionId))
    .slice(0, revise ? REVISE_MAX_REVIEW : MAX_REVIEW)
    .map((r) => r.questionId);
  const studied = ranked.filter((c) => (s.mastery.get(c.conceptId)?.attempts ?? 0) > 0);
  let focus = pickDistinct(revise && studied.length ? studied : ranked, comeback ? 1 : 2);
  // Teaching Engine: if the top concept's chapter is weak because a foundation chapter is weak, teach that first.
  const top = focus[0];
  if (top) {
    const states = chapterStates(s.concepts.map((c) => ({ chapterId: c.chapterId, mastery: s.mastery.get(c.id)?.mastery ?? DEFAULT_MASTERY, attempts: s.mastery.get(c.id)?.attempts ?? 0 })));
    const rc = rootCause(top.chapterId, states);
    if (rc) {
      const fix = s.concepts
        .filter((c) => c.chapterId === rc.root && (s.mastery.get(c.id)?.attempts ?? 0) > 0)
        .map((c) => ({ conceptId: c.id, chapterId: c.chapterId, name: c.name, mastery: s.mastery.get(c.id)!.mastery, probability: c.probability }))
        .sort((a, b) => a.mastery - b.mastery || a.conceptId.localeCompare(b.conceptId))[0];
      if (fix) {
        focus = [fix, ...focus.filter((f) => f.conceptId !== fix.conceptId)].slice(0, focus.length);
        reasons.push({ key: "rsRoot", vars: { root: fix.name, target: top.name } });
      }
    }
  }
  const lead = focus[0];
  if (lead && s.plan?.fix.includes(lead.chapterId)) reasons.push({ key: "rsPlanFix", vars: { name: lead.name } });
  else if (lead && s.plan?.learn.includes(lead.chapterId)) reasons.push({ key: "rsPlanLearn", vars: { name: lead.name } });
  for (const c of focus) {
    reasons.push({ key: "rsWeak", vars: { name: c.name, p: pct(c.mastery) } });
    if (c.probability >= HIGH_PROBABILITY) reasons.push({ key: "rsHighProb", vars: { name: c.name } });
  }
  if (reviewIds.length) reasons.push({ key: "rsReview", vars: { n: reviewIds.length } });

  const tips = new Map((s.lastCoach ?? []).map((d) => [d.type, d.count]));
  if ((tips.get("guessing-loss") ?? 0) >= 3) reasons.push({ key: "rsGuessTip" });
  if ((tips.get("time-pressure") ?? 0) >= 3) reasons.push({ key: "rsTimeTip" });

  return {
    kind: reviewIds.length >= REVIEW_DAY_THRESHOLD ? "review" : "focus",
    focus,
    reviewIds,
    totalQuestions: total,
    reasons,
  };
}

export interface ConceptPoolQuestion {
  id: string;
  conceptId: string;
  chapterId: string;
  seen: boolean;
  /** How much the NCERT line(s) this question tests need work (lines.linePriority); higher goes first. */
  priority?: number;
}

function shuffle<T>(xs: T[], rng: Rng): T[] {
  const a = [...xs];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/**
 * Questions for the focus concepts, shared out evenly; fresh questions first, then seen ones; within each group,
 * questions on NCERT lines that most need work (gold / high lines not mastered) first. If a concept runs short, the
 * rest come from the same chapter. Review questions go first and are never picked twice.
 */
export function pickForConcepts(
  pool: ConceptPoolQuestion[],
  focus: FocusConcept[],
  count: number,
  exclude: Set<string>,
  rng: Rng = Math.random,
): string[] {
  const picked: string[] = [];
  const used = new Set(exclude);
  const byNeed = (xs: ConceptPoolQuestion[]) => shuffle(xs, rng).sort((a, b) => (b.priority ?? 0) - (a.priority ?? 0));
  const take = (qs: ConceptPoolQuestion[], n: number) => {
    const ordered = [...byNeed(qs.filter((q) => !q.seen && !used.has(q.id))), ...byNeed(qs.filter((q) => q.seen && !used.has(q.id)))];
    for (const q of ordered.slice(0, n)) {
      picked.push(q.id);
      used.add(q.id);
    }
  };
  focus.forEach((c, i) => {
    const share = Math.floor(count / focus.length) + (i < count % focus.length ? 1 : 0);
    const before = picked.length;
    take(pool.filter((q) => q.conceptId === c.conceptId), share);
    const short = share - (picked.length - before);
    if (short > 0) take(pool.filter((q) => q.chapterId === c.chapterId), short);
  });
  return picked;
}
