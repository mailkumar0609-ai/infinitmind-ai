import type { AiKind } from "@/config/content";

/**
 * Plans (founder pricing doc, 2026-10-30). Plans differ only in how much AI help a student gets each day; tests, the
 * NCERT reader, the course plan and the weekly mock are free for everyone. Limits reset at midnight (India).
 * Free answers doubts with the fast model. Explanations always use the main model: each one is written once and
 * shared by every student.
 */
export type PlanId = "free" | "plus" | "pro";
export const PLAN_IDS: PlanId[] = ["free", "plus", "pro"];

export interface PlanSpec {
  limits: Record<AiKind, number>;
  fastTutor: boolean;
  monthlyInr: number;
  tillNeetInr: number | null;
}

export const PLANS: Record<PlanId, PlanSpec> = {
  free: { limits: { tutor: 2, explain: 2, agent: 0 }, fastTutor: true, monthlyInr: 0, tillNeetInr: null },
  plus: { limits: { tutor: 10, explain: 10, agent: 3 }, fastTutor: false, monthlyInr: 299, tillNeetInr: 2999 },
  pro: { limits: { tutor: 20, explain: 20, agent: 10 }, fastTutor: false, monthlyInr: 499, tillNeetInr: 4499 },
};

/** New students get this plan free for TRIAL_DAYS (the default of profiles.trial_ends_at, migration 0032). */
export const TRIAL_PLAN: PlanId = "plus";
export const TRIAL_DAYS = 7;
/** Show "your trial ends soon" on Today from this many days before the end. */
export const TRIAL_WARN_DAYS = 2;
