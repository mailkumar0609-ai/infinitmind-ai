import "server-only";

/** Razorpay keys (server-only secrets in Vercel). Test keys (rzp_test_…) until the account is activated. */
export function razorpayConfigured(): boolean {
  return Boolean(process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET);
}

export const razorpayKeyId = () => process.env.RAZORPAY_KEY_ID ?? "";
export const razorpaySecret = () => process.env.RAZORPAY_KEY_SECRET ?? "";
export const razorpayWebhookSecret = () => process.env.RAZORPAY_WEBHOOK_SECRET ?? "";

/** Creates a Razorpay order (Orders API). Returns the order id, or null if Razorpay refused. */
export async function createOrder(amountPaise: number, receipt: string, notes: Record<string, string>): Promise<string | null> {
  const auth = Buffer.from(`${razorpayKeyId()}:${razorpaySecret()}`).toString("base64");
  const res = await fetch("https://api.razorpay.com/v1/orders", {
    method: "POST",
    headers: { authorization: `Basic ${auth}`, "content-type": "application/json" },
    body: JSON.stringify({ amount: amountPaise, currency: "INR", receipt, notes }),
    cache: "no-store",
  });
  if (!res.ok) return null;
  const data = (await res.json().catch(() => null)) as { id?: unknown } | null;
  return typeof data?.id === "string" ? data.id : null;
}
