"use server";

import { requireStudent } from "@/lib/auth/dal";
import { getSupabaseAdminServer } from "@/lib/supabaseServer";
import { getPlanState } from "@/lib/planServer";
import { checkoutSignatureOk, orderTerms } from "@/lib/payments";
import { createOrder, razorpayConfigured, razorpayKeyId, razorpaySecret } from "@/lib/razorpay";
import { examYearFor } from "@/config/tracks";
import type { MsgKey } from "@/lib/i18n";

export type CheckoutStart =
  | { ok: true; keyId: string; orderId: string; amountPaise: number; email: string; description: string }
  | { ok: false; error: MsgKey };

/** Creates an order for this student at the config price. The browser then opens Razorpay Checkout with it. */
export async function startCheckout(plan: string, period: string): Promise<CheckoutStart> {
  const { user, profile } = await requireStudent("/plans");
  if (!razorpayConfigured()) return { ok: false, error: "paymentsSoon" };
  const db = getSupabaseAdminServer();
  const now = new Date();
  const current = await getPlanState(db, user.id, now);
  const examYear = examYearFor(profile.studyStage ?? "class12", profile.targetYear, now);
  const terms = orderTerms({ plan, period, current, examYear, now });
  if (!terms.ok) return { ok: false, error: terms.error === "lower" ? "payLower" : "payFailed" };

  const receipt = `im_${user.id.slice(0, 8)}_${now.getTime().toString(36)}`;
  const orderId = await createOrder(terms.amountPaise, receipt, { student: user.id, plan, period });
  if (!orderId) return { ok: false, error: "payFailed" };
  const { error } = await db.from("payments").insert({
    student_id: user.id,
    order_id: orderId,
    plan,
    period,
    amount_paise: terms.amountPaise,
    plan_until: terms.until.toISOString(),
  });
  if (error) return { ok: false, error: "payFailed" };
  return {
    ok: true,
    keyId: razorpayKeyId(),
    orderId,
    amountPaise: terms.amountPaise,
    email: user.email ?? "",
    description: `${plan === "pro" ? "Pro" : "Plus"} · ${period === "neet" ? `till NEET ${examYear}` : "30 days"}`,
  };
}

/** Checkout success callback: check Razorpay's signature, check the order is this student's, then turn the plan on. */
export async function finishCheckout(orderId: string, paymentId: string, signature: string): Promise<{ ok: boolean }> {
  const { user } = await requireStudent("/plans");
  if (!checkoutSignatureOk(orderId, paymentId, signature, razorpaySecret())) return { ok: false };
  const db = getSupabaseAdminServer();
  const { data: row } = await db.from("payments").select("student_id").eq("order_id", orderId).maybeSingle();
  if (!row || row.student_id !== user.id) return { ok: false };
  const { data, error } = await db.rpc("confirm_payment", { p_order: orderId, p_payment: paymentId });
  return { ok: !error && (data === "ok" || data === "already") };
}
