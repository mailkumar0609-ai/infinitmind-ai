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

/** What can be bought: a 30-day pass (one-time, no auto-renewal) or the plan until the student's NEET. */
export type PlanPeriod = "month" | "neet";
export const PAID_PLANS = ["plus", "pro"] as const;
export type PaidPlan = (typeof PAID_PLANS)[number];
export const MONTH_DAYS = 30;
/** Ordering for "you already have a higher plan". */
export const PLAN_RANK: Record<PlanId, number> = { free: 0, plus: 1, pro: 2 };
/** Refund window and contact shown next to the buy buttons (pricing doc: 7-day refund, no questions). */
export const REFUND_DAYS = 7;
export const SUPPORT_EMAIL = "admin@infinitmindai.co.in";
