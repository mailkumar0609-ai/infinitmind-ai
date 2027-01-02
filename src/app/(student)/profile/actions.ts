"use server";

import { redirect } from "next/navigation";
import { refresh } from "next/cache";
import { getSupabaseAdminServer, getSupabaseServer } from "@/lib/supabaseServer";
import { getProfile, getSessionUser } from "@/lib/auth/dal";
import { requestParentalConsent } from "@/lib/auth/consentRequests";
import { parseEmail, parseProfileUpdate } from "@/lib/validation/profile";
import type { MsgKey } from "@/lib/i18n";

export interface FormState {
  error: MsgKey | null;
  done: MsgKey | null;
}

export async function updateProfile(_prev: FormState, fd: FormData): Promise<FormState> {
  const user = await getSessionUser();
  if (!user) redirect("/login?next=/profile");
  const parsed = parseProfileUpdate(fd, new Date());
  if (!parsed.ok) return { error: parsed.error, done: null };
  const d = parsed.data;
  const supabase = await getSupabaseServer();
  const before = await getProfile();
  // A target score set for one exam means nothing for the other (720, 300 or 360 marks): drop it when the exam changes.
  const examChanged = before !== null && (before.exam !== d.exam || before.jeeGoal !== d.jeeGoal);
  const { error } = await supabase
    .from("profiles")
    .update({
      display_name: d.displayName,
      preferred_language: d.preferredLanguage,
      study_stage: d.studyStage,
      target_year: d.targetYear,
      exam: d.exam,
      jee_goal: d.jeeGoal,
      ...(examChanged ? { target_score: null } : {}),
    })
    .eq("id", user.id);
  if (error) return { error: "errSave", done: null };
  // Re-render the page (and the menu in the layout) so a new language shows at once, not after a manual reload.
  refresh();
  return { error: null, done: "saved" };
}

/** Send (or re-send) the consent link. The student may correct the parent's address here. */
export async function resendConsent(_prev: FormState, fd: FormData): Promise<FormState> {
  const user = await getSessionUser();
  if (!user) redirect("/login?next=/profile");
  const profile = await getProfile();
  if (!profile?.onboarded || profile.isMinor !== true || profile.parentalConsentAt) return { error: null, done: null };

  const parsed = parseEmail(fd.get("parentEmail"));
  if (!parsed.ok || parsed.email === user.email.toLowerCase()) return { error: "errParentEmail", done: null };

  const result = await requestParentalConsent({
    studentId: user.id,
    parentEmail: parsed.email,
    parentName: null,
    studentName: profile.displayName,
    lang: profile.preferredLanguage,
  });
  if (result === "too_many") return { error: "errTooMany", done: null };
  if (result === "failed") return { error: "errSend", done: null };
  if (result === "email_paused") return { error: "errEmailPaused", done: null };
  return { error: null, done: "consentSent" };
}

/** Right to erasure: deletes the auth user; profile, consents, attempts and answers cascade. */
export async function deleteAccount(_prev: FormState, fd: FormData): Promise<FormState> {
  const user = await getSessionUser();
  if (!user) redirect("/login?next=/profile");
  if (fd.get("confirm") !== "DELETE") return { error: "errDeleteConfirm", done: null };
  const admin = getSupabaseAdminServer();
  const { error } = await admin.auth.admin.deleteUser(user.id);
  if (error) return { error: "errSave", done: null };
  const supabase = await getSupabaseServer();
  await supabase.auth.signOut();
  redirect("/");
}

/** Turn the daily mission email on or off (the student's own setting). */
export async function setMissionReminders(fd: FormData): Promise<void> {
  const user = await getSessionUser();
  if (!user) redirect("/login?next=/profile");
  const on = fd.get("on") === "1";
  const supabase = await getSupabaseServer();
  await supabase.from("profiles").update({ mission_reminders: on }).eq("id", user.id);
  redirect("/profile");
}
