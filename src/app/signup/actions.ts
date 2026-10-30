"use server";

import { redirect } from "next/navigation";
import { getSupabaseServer } from "@/lib/supabaseServer";
import { confirmUrl } from "@/lib/auth/confirmUrl";
import { parseEmail } from "@/lib/validation/profile";
import { parsePassword, parseUsername } from "@/lib/validation/credentials";
import type { MsgKey } from "@/lib/i18n";

export interface SignupState {
  error: MsgKey | null;
  sentTo: string | null;
}

/**
 * Create an account: email + username + password. Supabase emails a link; the link signs the student in and
 * lands on /onboarding, which saves the username (kept in the account until then).
 */
export async function signup(_prev: SignupState, fd: FormData): Promise<SignupState> {
  const email = parseEmail(fd.get("email"));
  if (!email.ok) return { error: email.error, sentTo: null };
  const username = parseUsername(fd.get("username"));
  if (!username.ok) return { error: username.error, sentTo: null };
  const password = parsePassword(fd.get("password"), fd.get("confirm"));
  if (!password.ok) return { error: password.error, sentTo: null };

  const supabase = await getSupabaseServer();
  const { data, error } = await supabase.auth.signUp({
    email: email.email,
    password: password.password,
    options: { data: { username: username.username }, emailRedirectTo: await confirmUrl("/onboarding") },
  });
  if (error) {
    if (error.code === "email_address_invalid") return { error: "errEmail", sentTo: null };
    if (error.status === 429 || error.code === "over_email_send_rate_limit") return { error: "errRateLimit", sentTo: null };
    if (error.code === "weak_password") return { error: "errPasswordWeak", sentTo: null };
    return { error: "errSend", sentTo: null };
  }
  // Email confirmation switched off in Supabase: the account is already signed in.
  if (data.session) redirect("/onboarding");
  // Supabase returns a user with no identities when this email already has an account (no email is sent).
  if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
    return { error: "errAlreadyRegistered", sentTo: null };
  }
  return { error: null, sentTo: email.email };
}
