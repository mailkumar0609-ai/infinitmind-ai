import { createHmac, timingSafeEqual } from "node:crypto";
import { MONTH_DAYS, PLAN_RANK, PLANS, type PaidPlan, type PlanPeriod } from "@/config/plans";
import { examDate } from "@/config/tracks";
import type { PlanState } from "@/lib/plans";

const DAY = 86_400_000;

export type OrderTerms = { ok: true; amountPaise: number; until: Date } | { ok: false; error: "lower" | "invalid" };

/**
 * Price and end date of a purchase. The price always comes from config (never from the browser).
 * Month: 30 days, added to the end of the same plan if it is still running. Till NEET: until the day after the exam.
 * A lower plan cannot be bought while a higher paid plan is running.
 */
export function orderTerms(x: { plan: string; period: string; current: PlanState; examYear: number; now: Date }): OrderTerms {
  const { plan, period, current, now } = x;
  if ((plan !== "plus" && plan !== "pro") || (period !== "month" && period !== "neet")) return { ok: false, error: "invalid" };
  if (current.source === "paid" && PLAN_RANK[current.plan] > PLAN_RANK[plan]) return { ok: false, error: "lower" };
  const spec = PLANS[plan as PaidPlan];
  const inr = period === "month" ? spec.monthlyInr : spec.tillNeetInr;
  if (!inr) return { ok: false, error: "invalid" };
  let until: Date;
  if (period === "month") {
    const running = current.source === "paid" && current.plan === plan && current.until && current.until > now;
    until = new Date((running ? current.until!.getTime() : now.getTime()) + MONTH_DAYS * DAY);
  } else {
    until = new Date(examDate(x.examYear).getTime() + DAY);
    if (until <= now) return { ok: false, error: "invalid" };
  }
  return { ok: true, amountPaise: inr * 100, until };
}

function sameHex(want: string, got: string): boolean {
  const a = Buffer.from(want, "utf8");
  const b = Buffer.from(String(got ?? ""), "utf8");
  return a.length === b.length && timingSafeEqual(a, b);
}

/** Razorpay Checkout success: signature = HMAC-SHA256(order_id + "|" + payment_id, key secret), hex. */
export function checkoutSignatureOk(orderId: string, paymentId: string, signature: string, secret: string): boolean {
  if (!orderId || !paymentId || !signature || !secret) return false;
  return sameHex(createHmac("sha256", secret).update(`${orderId}|${paymentId}`).digest("hex"), signature);
}

/** Razorpay webhook: X-Razorpay-Signature = HMAC-SHA256(raw body, webhook secret), hex. */
export function webhookSignatureOk(rawBody: string, signature: string | null, secret: string): boolean {
  if (!signature || !secret) return false;
  return sameHex(createHmac("sha256", secret).update(rawBody).digest("hex"), signature);
}

export type { PlanPeriod };
