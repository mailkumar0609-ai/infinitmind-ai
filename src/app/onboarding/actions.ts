"use server";

import { redirect } from "next/navigation";
import { getSupabaseServer } from "@/lib/supabaseServer";
import { getSessionUser } from "@/lib/auth/dal";
import { requestParentalConsent } from "@/lib/auth/consentRequests";
import { parseOnboarding } from "@/lib/validation/profile";
import { parseUsername } from "@/lib/validation/credentials";
import type { MsgKey } from "@/lib/i18n";

export interface OnboardingState {
  error: MsgKey | null;
}

export async function saveOnboarding(_prev: OnboardingState, fd: FormData): Promise<OnboardingState> {
  const user = await getSessionUser();
  if (!user) redirect("/login?next=/onboarding");

  const parsed = parseOnboarding(fd, user.email, new Date());
  if (!parsed.ok) return { error: parsed.error };
  const d = parsed.data;

  // Insert as the student (RLS + column grants: they cannot set consent fields, and only once).
  const supabase = await getSupabaseServer();
  // Username chosen on the sign-up form (kept in the account until now); the password is already set.
  const { data: auth } = await supabase.auth.getUser();
  const pending = parseUsername(auth.user?.user_metadata?.username);
  const { error } = await supabase.from("profiles").insert({
    ...(pending.ok ? { username: pending.username } : {}),
    id: user.id,
    display_name: d.displayName,
    preferred_language: d.preferredLanguage,
    study_stage: d.studyStage,
    exam: d.exam,
    jee_goal: d.jeeGoal,
    target_year: d.targetYear,
    ...(d.targetScore ? { target_score: d.targetScore } : {}),
    is_minor: d.isMinor,
    onboarded_at: new Date().toISOString(),
  });
  if (error) {
    // Already onboarded (double submit or back button): just go to the profile.
    const { data: existing } = await supabase.from("profiles").select("onboarded_at").eq("id", user.id).maybeSingle();
    if (existing?.onboarded_at) redirect("/today");
    return { error: "errSave" };
  }

  if (d.isMinor && d.parentEmail) {
    await requestParentalConsent({
      studentId: user.id,
      parentEmail: d.parentEmail,
      parentName: d.parentName,
      studentName: d.displayName,
      lang: d.preferredLanguage,
    });
    redirect("/profile"); // a minor waits for the parent's consent there
  }
  redirect("/today");
}
