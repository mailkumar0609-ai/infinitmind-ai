import { NextResponse, type NextRequest } from "next/server";
import { getSupabaseAdminServer } from "@/lib/supabaseServer";
import { webhookSignatureOk } from "@/lib/payments";
import { razorpayWebhookSecret } from "@/lib/razorpay";

/**
 * Razorpay webhook (set in the Razorpay dashboard: URL /api/razorpay, events payment.captured and refund.processed).
 * payment.captured turns the plan on even if the student closed the app before the checkout callback ran.
 * refund.processed with the whole amount refunded ends that payment's plan.
 */
export async function POST(request: NextRequest) {
  const raw = await request.text();
  if (!webhookSignatureOk(raw, request.headers.get("x-razorpay-signature"), razorpayWebhookSecret())) {
    return NextResponse.json({ ok: false }, { status: 401 });
  }
  const body = JSON.parse(raw) as {
    event?: string;
    payload?: { payment?: { entity?: { id?: string; order_id?: string; amount?: number; amount_refunded?: number } } };
  };
  const pay = body.payload?.payment?.entity;
  const db = getSupabaseAdminServer();
  if (body.event === "payment.captured" && pay?.id && pay.order_id) {
    await db.rpc("confirm_payment", { p_order: pay.order_id, p_payment: pay.id });
  } else if (body.event === "refund.processed" && pay?.id && (pay.amount_refunded ?? 0) >= (pay.amount ?? Infinity)) {
    await db.rpc("refund_payment", { p_payment: pay.id });
  }
  return NextResponse.json({ ok: true });
}
