"use server";

import { refresh } from "next/cache";
import { prepChoice } from "@/config/neetPattern";
import { getProfile, getSessionUser } from "@/lib/auth/dal";
import { getSupabaseServer } from "@/lib/supabaseServer";
import { parseStudyHours } from "@/config/tracks";
import { parseTargetScore, TARGET_RANGE } from "@/lib/goal";

/** Saves the student's own daily study hours (RLS: own profile; column grant in migration 0030). */
export async function setStudyHours(fd: FormData): Promise<void> {
  const user = await getSessionUser();
  if (!user) return;
  const hours = parseStudyHours(fd.get("hours"));
  if (hours === undefined) return;
  const supabase = await getSupabaseServer();
  await supabase.from("profiles").update({ daily_study_hours: hours }).eq("id", user.id);
  refresh();
}

/** Saves the student's own target score for the Goal Agent (column grant in migration 0039). */
export async function setTargetScore(fd: FormData): Promise<void> {
  const user = await getSessionUser();
  if (!user) return;
  const profile = await getProfile();
  if (!profile) return;
  const target = parseTargetScore(fd.get("target"), TARGET_RANGE[prepChoice(profile.exam, profile.jeeGoal)]);
  if (target === undefined) return;
  const supabase = await getSupabaseServer();
  await supabase.from("profiles").update({ target_score: target }).eq("id", user.id);
  refresh();
}

/** "Skip for now" on the plan card's target step: remembered on this device; the goal can be set any time later. */
export async function skipTargetScore(): Promise<void> {
  const { cookies } = await import("next/headers");
  (await cookies()).set("goal_skip", "1", { maxAge: 365 * 86_400, path: "/", sameSite: "lax", httpOnly: true, secure: true });
  refresh();
}
