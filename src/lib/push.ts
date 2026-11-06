import "server-only";
import webpush from "web-push";

/**
 * Web Push (browsers and the installed web app). Keys: NEXT_PUBLIC_VAPID_PUBLIC_KEY (also used by the browser to
 * subscribe), VAPID_PRIVATE_KEY (server only), VAPID_SUBJECT (a mailto: for the push services). Never throws.
 *   ok      delivered to the push service
 *   gone    the browser removed this subscription (404 / 410): delete it
 *   failed  anything else (count it; a subscription failing many times is dropped)
 */
export type PushResult = "ok" | "gone" | "failed" | "off";

export function pushConfigured(): boolean {
  return !!(process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY);
}

let ready = false;

export async function sendPush(sub: { endpoint: string; p256dh: string; auth: string }, payload: { title: string; body: string; url: string; tag: string }): Promise<PushResult> {
  if (!pushConfigured()) return "off";
  if (!ready) {
    webpush.setVapidDetails(process.env.VAPID_SUBJECT ?? "https://www.infinitmindai.co.in", process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY!, process.env.VAPID_PRIVATE_KEY!);
    ready = true;
  }
  try {
    await webpush.sendNotification({ endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } }, JSON.stringify(payload), { TTL: 3 * 3600, urgency: "normal", topic: payload.tag.slice(0, 32) });
    return "ok";
  } catch (e) {
    const status = (e as { statusCode?: number }).statusCode;
    return status === 404 || status === 410 ? "gone" : "failed";
  }
}
