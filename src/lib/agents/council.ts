/**
 * Agent council — the agents disagree in the open, a fixed order of rules decides, and the goal is never quietly lost.
 *
 * Every morning, before the mission is built, the agents state what they want for today:
 *   Goal Agent       today's size for the goal pace (missionSize) and a full mock when it is due
 *   Wellbeing agent  rest after a long streak (restDay), steady work after falling scores (scoreDip), an easy return
 *   Study Agent      a short mission after missed days (comeback / welcome back)
 *   Coordinator      light days, an accepted pause, an accepted extra mock (applied before the council)
 * Rules, in this order:
 *   1. the student's own decision wins (an accepted pause or extra mock)
 *   2. health caps today's load — never to nothing (a habit floor)
 *   3. the goal keeps its work: every question health takes away today becomes "make-up" that comes back on the next
 *      good days (at most MAKEUP_PER_DAY a day, never above MAX_DAY, never while health asks for rest), and expires
 *      after MAKEUP_EXPIRES_DAYS so it never piles up; a mock is moved at most MOCK_DELAY_MAX days, never dropped
 * The output says who wanted what, what was decided and why; the mission's "Why" shows it to the student.
 * Deterministic, explainable, no LLM. It never marks.
 */
export const LIGHT_SIZE = 12;
export const STEADY_CAP = 20;
export const MAKEUP_PER_DAY = 5;
export const MAX_DAY = 30;
export const MAKEUP_MAX = 60;
export const MAKEUP_EXPIRES_DAYS = 14;
export const MOCK_DELAY_MAX = 2;

export type Health = "none" | "comeBack" | "scoreDip" | "restDay";

/** What the council carries from one day to the next (logged in agent_events council/day). */
export interface CouncilMemory {
  /** Questions owed to the goal. */
  makeup: number;
  /** Day the oldest make-up was added (it expires after MAKEUP_EXPIRES_DAYS). */
  makeupSince: string | null;
  /** Days today's due mock has already been moved. */
  mockDelayed: number;
}

export const EMPTY_MEMORY: CouncilMemory = { makeup: 0, makeupSince: null, mockDelayed: 0 };

export interface Reason {
  key: string;
  vars?: Record<string, string | number>;
}

const days = (a: string, b: string) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000);

/** Step 1, before the Study Agent builds a mock: does today's due mock happen? */
export function mockCall(x: { mockDue: boolean; health: Health; memory: CouncilMemory; studentMock: boolean }): { postpone: boolean; reasons: Reason[] } {
  if (!x.mockDue || x.studentMock) return { postpone: false, reasons: [] };
  const wantsRest = x.health === "restDay" || x.health === "comeBack";
  if (!wantsRest) return { postpone: false, reasons: [] };
  if (x.memory.mockDelayed >= MOCK_DELAY_MAX) return { postpone: false, reasons: [{ key: "rsCnMockNow", vars: { n: x.memory.mockDelayed } }] };
  return { postpone: true, reasons: [{ key: "rsCnMockLater", vars: { left: MOCK_DELAY_MAX - x.memory.mockDelayed - 1 } }] };
}

export interface SizeInput {
  today: string;
  /** The Study Agent's size after the coordinator's changes (comeback, light day or pause already in it). */
  size: number;
  kind: string;
  /** The Goal Agent's size for the goal pace. */
  goalSize: number;
  health: Health;
  /** Which agent already shortened the mission: the Study Agent after missed days, a coordinator light day, a pause. */
  shortenedBy: "comeback" | "light" | "pause" | null;
  yesterdayDone: boolean;
  memory: CouncilMemory;
  /** Step 1 moved a mock today (the mission is a normal one instead). */
  mockMoved: boolean;
}

export interface SizeCall {
  size: number;
  memory: CouncilMemory;
  reasons: Reason[];
  /** Agents that disagreed today (for the log). */
  disagreed: { topic: "size" | "mock"; sides: string[]; decided: string }[];
}

/** Step 2, after the Study Agent and the coordinator: today's size, the make-up owed to the goal, and the reasons. */
export function sizeCall(x: SizeInput): SizeCall {
  let memory = { ...x.memory, mockDelayed: x.mockMoved ? x.memory.mockDelayed + 1 : x.kind === "mock" ? 0 : x.memory.mockDelayed };
  // make-up expires so it never turns into a mountain
  if (memory.makeupSince && days(memory.makeupSince, x.today) > MAKEUP_EXPIRES_DAYS) memory = { ...memory, makeup: 0, makeupSince: null };
  const reasons: Reason[] = [];
  const disagreed: SizeCall["disagreed"] = [];
  if (x.mockMoved) disagreed.push({ topic: "mock", sides: ["goal:mock", `wellbeing:${x.health}`], decided: "moved" });
  if (x.kind === "mock") return { size: x.size, memory, reasons, disagreed };

  // 1. the student's own pause wins; the Goal Agent re-plans instead of piling work after it (no make-up)
  if (x.shortenedBy === "pause") {
    reasons.push({ key: "rsCnPause", vars: { g: x.goalSize, t: x.size } });
    disagreed.push({ topic: "size", sides: [`goal:${x.goalSize}`, `student:${x.size}`], decided: "student" });
    return { size: x.size, memory, reasons, disagreed };
  }

  // 2. health caps today
  let size = x.size;
  let cap: { by: string; key: string } | null = null;
  if (x.health === "restDay" && size > LIGHT_SIZE) cap = { by: "wellbeing", key: "rsCnRest" };
  else if (x.health === "scoreDip" && size > STEADY_CAP) cap = { by: "wellbeing", key: "rsCnDip" };
  if (cap) size = cap.key === "rsCnRest" ? LIGHT_SIZE : STEADY_CAP;
  const by = cap?.by ?? (x.shortenedBy === "comeback" ? "comeback" : x.shortenedBy === "light" ? "coordinator" : null);
  const short = Math.max(0, x.goalSize - size);

  if (by && short > 0) {
    // 3. the goal keeps the work: today's shortfall comes back later
    const makeup = Math.min(MAKEUP_MAX, memory.makeup + short);
    memory = { ...memory, makeup, makeupSince: memory.makeupSince ?? x.today };
    const key = cap?.key ?? (by === "comeback" ? "rsCnComeback" : "rsCnLight");
    reasons.push({ key, vars: { g: x.goalSize, t: size, d: short } });
    disagreed.push({ topic: "size", sides: [`goal:${x.goalSize}`, `${by}:${size}`], decided: by });
    return { size, memory, reasons, disagreed };
  }

  // healthy day after a done day: pay back some make-up
  if (memory.makeup > 0 && x.health === "none" && x.yesterdayDone && !x.shortenedBy) {
    const add = Math.min(MAKEUP_PER_DAY, memory.makeup, Math.max(0, MAX_DAY - size));
    if (add > 0) {
      size += add;
      const left = memory.makeup - add;
      memory = { ...memory, makeup: left, makeupSince: left > 0 ? memory.makeupSince : null };
      reasons.push({ key: "rsCnRepay", vars: { n: add, left } });
    }
  }
  return { size, memory, reasons, disagreed };
}
