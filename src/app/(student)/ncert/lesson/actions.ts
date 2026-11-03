"use server";

import { getConsentState, getProfile, getSessionUser } from "@/lib/auth/dal";
import { getSupabaseAdminServer } from "@/lib/supabaseServer";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** A student reports a lesson (once each); the second report withdraws it (rule 4). */
export async function reportLessonAction(lessonId: string, note: string): Promise<boolean> {
  if (!UUID.test(lessonId)) return false;
  const user = await getSessionUser();
  const profile = user ? await getProfile() : null;
  if (!user || !profile?.onboarded || !(await getConsentState(profile)).tracking) return false;
  const { error } = await getSupabaseAdminServer().rpc("report_lesson", { p_lesson: lessonId, p_student: user.id, p_note: String(note ?? "").slice(0, 300) });
  return !error;
}
