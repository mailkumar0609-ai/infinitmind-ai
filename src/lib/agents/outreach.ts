/**
 * Outreach agent — the agents reach the student at the right moment instead of waiting to be opened.
 *
 * Every hour (Supabase pg_cron → /api/agent/nudge) it looks at one student and decides whether ONE short message
 * would help right now, and which:
 *   coordinator  a plan change is waiting for the student (accept / not now)
 *   mission      today's mission is ready but not started, an hour after the time this student usually studies
 *   streak       evening, the mission is not done and a streak of 2+ days is at risk
 *   checkpoint   a checkpoint is a few days away and the predicted score is behind it
 *   comeback     no study for 3+ days: a small, easy restart (weekly after two weeks)
 * Never noise: quiet hours (22:00–07:00 IST), at most 2 a day, one of a kind a day, and after 3 unopened messages in a
 * row at most one every 2 days. The student's own switch turns it all off. Pure and deterministic; the server sends.
 *
 * localSchedule() makes the same decisions ahead of time for the Android app, which shows them as on-phone reminders
 * (no internet or account needed); they are replaced every time the app opens.
 */
import { OUTREACH as O } from "@/config/outreach";

export type NudgeKind = "coordinator" | "mission" | "streak" | "checkpoint" | "comeback";

export interface OutreachFacts {
  /** IST hour now (0–23) and today's IST date. */
  hour: number;
  today: string;
  usualHour: number;
  mission: { status: "ready" | "started" | "done" | "expired"; questions: number; minutes: number } | null;
  /** Completed missions in a row, ending yesterday. */
  streak: number;
  /** A coordinator change waiting for the student, and how many hours it has waited. */
  pendingChange: { hours: number } | null;
  /** The next checkpoint and the predicted score now. */
  checkpoint: { date: string; score: number } | null;
  projected: number | null;
  /** Days since the last test (null: never). */
  inactiveDays: number | null;
  /** Messages sent recently, newest first: kind, IST date, opened or not. */
  recent: { kind: NudgeKind; day: string; opened: boolean }[];
}

export interface Nudge {
  kind: NudgeKind;
  vars: Record<string, string | number>;
  /** Where one tap takes the student. */
  url: string;
}

const days = (a: string, b: string) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000);
const addDays = (d: string, n: number) => new Date(Date.parse(`${d}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

/** The student's usual study hour (IST): the median start hour of their recent tests, else the default. */
export function usualHour(startHoursIst: number[]): number {
  if (startHoursIst.length < O.minForUsualHour) return O.defaultHour;
  const s = [...startHoursIst].sort((a, b) => a - b);
  const h = s[Math.floor(s.length / 2)];
  return Math.min(O.lastMissionHour - O.missionAfterHours, Math.max(O.quietUntil, h));
}

/** May anything be sent now? Quiet hours, the daily cap, and backing off after ignored messages. */
export function mayReach(f: Pick<OutreachFacts, "hour" | "today" | "recent">): boolean {
  if (f.hour < O.quietUntil || f.hour >= O.quietFrom) return false;
  const today = f.recent.filter((r) => r.day === f.today);
  if (today.length >= O.maxPerDay) return false;
  const lastN = f.recent.slice(0, O.ignoredLimit);
  if (lastN.length === O.ignoredLimit && lastN.every((r) => !r.opened)) {
    if (days(f.recent[0].day, f.today) < O.backoffDays) return false;
  }
  return true;
}

const sentWithin = (f: OutreachFacts, kind: NudgeKind, withinDays: number) => f.recent.some((r) => r.kind === kind && days(r.day, f.today) < withinDays);

/** The one message that helps most right now, or null. */
export function decideNudge(f: OutreachFacts): Nudge | null {
  if (!mayReach(f)) return null;
  const notDone = f.mission && (f.mission.status === "ready" || f.mission.status === "started");

  if (f.pendingChange && f.pendingChange.hours >= O.coordinatorAfterHours && !sentWithin(f, "coordinator", 1)) {
    return { kind: "coordinator", vars: {}, url: "/today#coordinator" };
  }
  if (notDone && f.hour >= f.usualHour + O.missionAfterHours && f.hour <= O.lastMissionHour && f.hour < O.streakHour && !sentWithin(f, "mission", 1)) {
    return { kind: "mission", vars: { n: f.mission!.questions, m: f.mission!.minutes }, url: "/today#mission" };
  }
  if (notDone && f.hour >= O.streakHour && f.streak >= O.streakMin && !sentWithin(f, "streak", 1)) {
    return { kind: "streak", vars: { d: f.streak }, url: "/today#mission" };
  }
  if (
    f.checkpoint &&
    f.projected !== null &&
    days(f.today, f.checkpoint.date) >= 0 &&
    days(f.today, f.checkpoint.date) <= O.checkpointDays &&
    f.checkpoint.score - f.projected > O.checkpointGap &&
    f.hour >= f.usualHour &&
    !sentWithin(f, "checkpoint", O.checkpointEveryDays)
  ) {
    return { kind: "checkpoint", vars: { s: f.checkpoint.score, p: f.projected, d: f.checkpoint.date }, url: "/plan/goal" };
  }
  if (f.inactiveDays !== null && f.inactiveDays >= O.comebackAfter && f.hour >= f.usualHour) {
    const every = f.inactiveDays > O.comebackWeeklyAfter ? 7 : O.comebackEveryDays;
    if (!sentWithin(f, "comeback", every)) return { kind: "comeback", vars: { d: f.inactiveDays }, url: "/today" };
  }
  return null;
}

export interface LocalReminder {
  /** IST date and hour to show it. */
  day: string;
  hour: number;
  kind: "mission" | "streak" | "next";
  vars: Record<string, string | number>;
  url: string;
}

/**
 * For the Android app: on-phone reminders for the next two days, made when the app opens (and replaced on every open,
 * so a finished mission cancels them). Today's are only added when the mission is not done and the time is ahead.
 */
export function localSchedule(f: Pick<OutreachFacts, "hour" | "today" | "usualHour" | "mission" | "streak">): LocalReminder[] {
  const out: LocalReminder[] = [];
  const at = Math.min(O.lastMissionHour, f.usualHour + O.missionAfterHours);
  const notDone = !f.mission || f.mission.status === "ready" || f.mission.status === "started";
  const q = f.mission?.questions ?? 20;
  const m = f.mission?.minutes ?? 20;
  if (notDone && f.hour < at) out.push({ day: f.today, hour: at, kind: "mission", vars: { n: q, m }, url: "/today#mission" });
  if (notDone && f.streak >= O.streakMin && f.hour < O.streakHour) out.push({ day: f.today, hour: O.streakHour, kind: "streak", vars: { d: f.streak }, url: "/today#mission" });
  const tomorrow = addDays(f.today, 1);
  out.push({ day: tomorrow, hour: at, kind: "next", vars: {}, url: "/today#mission" });
  return out;
}
