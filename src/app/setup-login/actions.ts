"use server";

import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth/dal";
import { getSupabaseServer } from "@/lib/supabaseServer";
import { parsePassword, parseUsername } from "@/lib/validation/credentials";
import type { MsgKey } from "@/lib/i18n";

export interface CredState {
  error: MsgKey | null;
  done: MsgKey | null;
}

/** First time: choose a username and a password (the email was already verified with a code). */
export async function setCredentials(_prev: CredState, fd: FormData): Promise<CredState> {
  const user = await getSessionUser();
  if (!user) redirect("/login?next=/setup-login");
  const u = parseUsername(fd.get("username"));
  if (!u.ok) return { error: u.error, done: null };
  const p = parsePassword(fd.get("password"), fd.get("confirm"));
  if (!p.ok) return { error: p.error, done: null };
  const supabase = await getSupabaseServer();
  const { error: ue } = await supabase.from("profiles").update({ username: u.username }).eq("id", user.id);
  if (ue) return { error: ue.code === "23505" ? "errUsernameTaken" : "errSave", done: null };
  const { error: pe } = await supabase.auth.updateUser({ password: p.password });
  if (pe) return { error: pe.code === "weak_password" ? "errPasswordWeak" : "errSave", done: null };
  redirect("/today");
}

/** Profile: a new password (the student is signed in; forgot it? sign in with an email code first). */
export async function changePassword(_prev: CredState, fd: FormData): Promise<CredState> {
  const user = await getSessionUser();
  if (!user) redirect("/login?next=/profile");
  const p = parsePassword(fd.get("password"), fd.get("confirm"));
  if (!p.ok) return { error: p.error, done: null };
  const supabase = await getSupabaseServer();
  const { error } = await supabase.auth.updateUser({ password: p.password });
  if (error && error.code !== "same_password") return { error: error.code === "weak_password" ? "errPasswordWeak" : "errSave", done: null };
  return { error: null, done: "passwordChanged" };
}
