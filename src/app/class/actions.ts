"use server";

import { redirect } from "next/navigation";
import { refresh } from "next/cache";
import { getProfile, getSessionUser } from "@/lib/auth/dal";
import { getSupabaseAdminServer } from "@/lib/supabaseServer";
import { canTrack } from "@/lib/consent";
import { newJoinCode, normaliseCode } from "@/lib/classes";

/** An adult account creates a class and gets a join code (writes go through the service role; RLS blocks direct writes). */
export async function createClass(fd: FormData): Promise<void> {
  const user = await getSessionUser();
  if (!user) redirect("/login?next=/class");
  const profile = await getProfile();
  if (profile?.isMinor !== false) return; // teachers must be adults (age known from onboarding)
  const name = String(fd.get("name") ?? "").trim().slice(0, 60);
  if (name.length < 2) return;
  const db = getSupabaseAdminServer();
  for (let i = 0; i < 5; i++) {
    const { error } = await db.from("classes").insert({ owner_id: user.id, name, join_code: newJoinCode() });
    if (!error) break;
  }
  refresh();
}

/** A student joins with the code. Minors only when their progress may be tracked (parental consent, DPDP). */
export async function joinClass(fd: FormData): Promise<void> {
  const user = await getSessionUser();
  if (!user) redirect("/login?next=/class");
  const profile = await getProfile();
  if (!profile || !canTrack({ onboarded: profile.onboarded, isMinor: profile.isMinor, parentalConsentAt: profile.parentalConsentAt })) return;
  const code = normaliseCode(fd.get("code"));
  if (code.length !== 6) return;
  const db = getSupabaseAdminServer();
  const { data: c } = await db.from("classes").select("id").eq("join_code", code).maybeSingle();
  if (!c) return;
  await db.from("class_members").upsert({ class_id: c.id, student_id: user.id });
  refresh();
}

export async function leaveClass(fd: FormData): Promise<void> {
  const user = await getSessionUser();
  if (!user) redirect("/login?next=/class");
  const id = String(fd.get("classId") ?? "");
  await getSupabaseAdminServer().from("class_members").delete().eq("class_id", id).eq("student_id", user.id);
  refresh();
}
