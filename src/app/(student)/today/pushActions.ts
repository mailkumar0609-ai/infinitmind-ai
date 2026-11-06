"use server";

import { getSessionUser } from "@/lib/auth/dal";
import { getSupabaseAdminServer } from "@/lib/supabaseServer";

const ok = (s: unknown, max: number) => typeof s === "string" && s.length > 0 && s.length <= max;

/** Saves this browser's push address for the signed-in student (one row per browser; a new student on it takes it over). */
export async function savePushSubscription(sub: { endpoint: string; p256dh: string; auth: string }): Promise<boolean> {
  const user = await getSessionUser();
  if (!user || !ok(sub?.endpoint, 1000) || !sub.endpoint.startsWith("https://") || !ok(sub.p256dh, 200) || !ok(sub.auth, 100)) return false;
  const { error } = await getSupabaseAdminServer()
    .from("push_subscriptions")
    .upsert({ student_id: user.id, endpoint: sub.endpoint, p256dh: sub.p256dh, auth: sub.auth, failures: 0 }, { onConflict: "endpoint" });
  return !error;
}

/** Turns reminders off on this browser (only the student's own row). */
export async function removePushSubscription(endpoint: string): Promise<void> {
  const user = await getSessionUser();
  if (!user || !ok(endpoint, 1000)) return;
  await getSupabaseAdminServer().from("push_subscriptions").delete().eq("endpoint", endpoint).eq("student_id", user.id);
}
