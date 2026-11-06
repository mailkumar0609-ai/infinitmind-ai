/**
 * Outreach limits (src/lib/agents/outreach.ts). The agents reach out only when a message helps right now, and never
 * become noise: quiet hours, a daily cap, one message of a kind a day, and backing off when messages are ignored.
 * Hours are India time (IST).
 */
export const OUTREACH = {
  quietFrom: 22,
  quietUntil: 7,
  maxPerDay: 2,
  /** Usual study hour when the student has too few tests to tell (5 pm). */
  defaultHour: 17,
  /** Tests needed to learn the student's usual hour. */
  minForUsualHour: 3,
  /** Mission reminder: this many hours after the usual hour, not later than lastMissionHour. */
  missionAfterHours: 1,
  lastMissionHour: 20,
  /** Streak reminder: from this hour, for a streak of at least streakMin days. */
  streakHour: 20,
  streakMin: 2,
  /** Checkpoint reminder: within this many days before it, when behind by more than checkpointGap marks. */
  checkpointDays: 5,
  checkpointGap: 10,
  checkpointEveryDays: 3,
  /** Comeback: after this many inactive days, every comebackEveryDays, weekly after comebackWeeklyAfter days. */
  comebackAfter: 3,
  comebackEveryDays: 3,
  comebackWeeklyAfter: 14,
  /** A coordinator change waiting this long gets one reminder a day. */
  coordinatorAfterHours: 1,
  /** Backing off: after ignoredLimit unopened messages in a row, at most one message every backoffDays. */
  ignoredLimit: 3,
  backoffDays: 2,
} as const;
