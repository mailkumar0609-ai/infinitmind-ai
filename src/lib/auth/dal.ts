import "server-only";
import { isExamId, type ExamId, type JeeGoal } from "@/config/neetPattern";
import { cache } from "react";
import { redirect } from "next/navigation";
import { getSupabaseServer } from "@/lib/supabaseServer";
import { canTrack, consentView, type ConsentStatus, type ConsentView } from "@/lib/consent";
import { toLang, type Lang } from "@/lib/i18n";

/**
 * Data Access Layer for the signed-in student. Every read goes through the Supabase server client, so the
 * session is verified with Supabase Auth (getUser), and Row Level Security still applies underneath.
 * Call these only inside a <Suspense> boundary (Cache Components): they read cookies at request time.
 */

export interface SessionUser {
  id: string;
  email: string;
}

export interface StudentProfile {
  displayName: string | null;
  preferredLanguage: Lang;
  studyStage: "class11" | "class12" | "dropper" | null;
  targetYear: number | null;
  /** Sign-in name (migration 0031); null until chosen on /setup-login. */
  username: string | null;
  /** Daily study hours the student chose (null = their track's default). */
  dailyStudyHours: number | null;
  targetScore: number | null;
  isMinor: boolean | null;
  parentalConsentAt: string | null;
  onboarded: boolean;
  /** Email when today's mission is ready (S: notifications). */
  missionReminders: boolean;
  /** Exam the student prepares for (migration 0064). */
  exam: ExamId;
  /** IIT-JEE students: JEE Main or JEE Advanced (migration 0070). */
  jeeGoal: JeeGoal;
}

export const getSessionUser = cache(async (): Promise<SessionUser | null> => {
  const supabase = await getSupabaseServer();
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user?.email) return null;
  return { id: data.user.id, email: data.user.email };
});

export async function requireUser(next = "/"): Promise<SessionUser> {
  const user = await getSessionUser();
  if (!user) redirect(`/login?next=${encodeURIComponent(next)}`);
  return user;
}

export const getProfile = cache(async (): Promise<StudentProfile | null> => {
  const user = await getSessionUser();
  if (!user) return null;
  const supabase = await getSupabaseServer();
  const { data } = await supabase
    .from("profiles")
    .select("display_name, preferred_language, study_stage, target_year, username, daily_study_hours, target_score, is_minor, parental_consent_at, onboarded_at, mission_reminders, exam, jee_goal")
    .eq("id", user.id)
    .maybeSingle();
  if (!data) return null;
  return {
    displayName: data.display_name,
    preferredLanguage: toLang(data.preferred_language),
    studyStage: data.study_stage,
    targetYear: data.target_year,
    username: data.username ?? null,
    dailyStudyHours: data.daily_study_hours ?? null,
    targetScore: data.target_score ?? null,
    isMinor: data.is_minor,
    parentalConsentAt: data.parental_consent_at,
    onboarded: data.onboarded_at !== null,
    missionReminders: data.mission_reminders !== false,
    exam: isExamId(data.exam) ? data.exam : "neet",
    jeeGoal: data.jee_goal === "advanced" ? "advanced" : "main",
  };
});

/** Signed in AND onboarded; otherwise redirect to /login or /onboarding. */
export async function requireStudent(next = "/"): Promise<{ user: SessionUser; profile: StudentProfile }> {
  const user = await requireUser(next);
  const profile = await getProfile();
  if (!profile?.onboarded) redirect("/onboarding");
  if (!profile.username) redirect("/setup-login"); // username + password once (founder request 2026-10-30)
  return { user, profile };
}

/** Pages built only from NEET data (forecasts, NCERT line cards, NEET mock, colleges): a JEE student is sent to `to`. */
export async function requireNeetStudent(next: string, to = "/today"): Promise<{ user: SessionUser; profile: StudentProfile }> {
  const s = await requireStudent(next);
  if (s.profile.exam !== "neet") redirect(to);
  return s;
}

export async function getConsentState(profile: StudentProfile): Promise<{ view: ConsentView; parentEmail: string | null; tracking: boolean }> {
  const user = await getSessionUser();
  let latest: { status: ConsentStatus; expiresAt: string; parentEmail: string } | null = null;
  if (user && profile.isMinor) {
    const supabase = await getSupabaseServer();
    const { data } = await supabase
      .from("parental_consents")
      .select("status, expires_at, parent_email")
      .eq("student_id", user.id)
      .neq("status", "superseded")
      .order("requested_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (data) latest = { status: data.status, expiresAt: data.expires_at, parentEmail: data.parent_email };
  }
  const state = { onboarded: profile.onboarded, isMinor: profile.isMinor, parentalConsentAt: profile.parentalConsentAt };
  return { view: consentView(state, latest, new Date()), parentEmail: latest?.parentEmail ?? null, tracking: canTrack(state) };
}
