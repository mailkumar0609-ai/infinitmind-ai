/**
 * Limits for the AI coordinator (src/lib/agents/coordinator.ts). The model can only choose changes inside these
 * bounds; code checks every proposal against them. Small changes start active (the student can undo); the rest wait
 * for the student to accept.
 */
export const COORDINATOR = {
  /** Light days: shorter missions while the student recovers. */
  lightDaysMax: 3,
  lightMissionSize: 10,
  /** Pause (school exams, illness): short revision-only missions, no mocks. */
  pauseDaysMax: 7,
  pauseMissionSize: 10,
  /** Focus chapters: these lead the mission. */
  focusChaptersMax: 3,
  focusDaysMax: 7,
  /** An extra full mock no later than this many days ahead. */
  extraMockWithinDays: 7,
  /** A new target must stay inside these. */
  targetMin: 200,
  targetMax: 720,
  /** Changes that start active without asking (when inside their limits). */
  autoApply: ["light_days", "focus_chapters"] as const,
  /** Events. Mock scores are out of 720. */
  mockBelowLine: 30,
  mockDrop: 40,
  mockAboveLine: 40,
  missedDays: 2,
  /** One proactive coordinator run per student per day at most (student messages use their own daily limit). */
  proactivePerDay: 1,
  /**
   * Evidence (docs/COORDINATOR_EVIDENCE.md): for these events, a random share is left to the normal plan with no extra
   * change (the holdout), so the weekly analysis can compare like with like. Never for a student's own request,
   * missed days or a burnout warning: those always get help.
   */
  holdoutShare: 0.2,
  holdoutEvents: ["mock_below_plan", "checkpoint_missed"] as const,
} as const;
