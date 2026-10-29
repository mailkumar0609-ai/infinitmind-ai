"use server";

import { refresh } from "next/cache";
import { getSessionUser } from "@/lib/auth/dal";
import { getSupabaseServer } from "@/lib/supabaseServer";
import { parseStudyHours } from "@/config/tracks";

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
