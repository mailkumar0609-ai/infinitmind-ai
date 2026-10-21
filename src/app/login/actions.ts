"use server";

import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { getSupabaseServer } from "@/lib/supabaseServer";
import { parseEmail, parseOtp, safeNextPath } from "@/lib/validation/profile";
import type { MsgKey } from "@/lib/i18n";

export interface LoginState {
  step: "email" | "code";
  email: string;
  error: MsgKey | null;
}

async function confirmUrl(next: string): Promise<string> {
  const base = process.env.APP_URL?.replace(/\/$/, "");
  if (base) return `${base}/auth/confirm?next=${encodeURIComponent(next)}`;
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000";
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  return `${proto}://${host}/auth/confirm?next=${encodeURIComponent(next)}`;
}

/**
 * One action for the whole sign-in form, by `intent`:
 *   send    → email → Supabase sends a sign-in link (and a number code, if the email template includes one)
 *   verify  → code → session cookie → /onboarding the first time, else the page they wanted
 *   restart → back to the email step
 */
export async function login(prev: LoginState, fd: FormData): Promise<LoginState> {
  const intent = fd.get("intent");
  const next = safeNextPath(fd.get("next"));
  if (intent === "restart") return { step: "email", email: "", error: null };

  if (intent === "send") {
    const parsed = parseEmail(fd.get("email"));
    if (!parsed.ok) return { step: "email", email: "", error: parsed.error };
    const supabase = await getSupabaseServer();
    const { error } = await supabase.auth.signInWithOtp({
      email: parsed.email,
      options: { shouldCreateUser: true, emailRedirectTo: await confirmUrl(next) },
    });
    if (error) {
      const limited = error.status === 429 || error.code === "over_email_send_rate_limit";
      return { step: "email", email: parsed.email, error: limited ? "errRateLimit" : "errSend" };
    }
    return { step: "code", email: parsed.email, error: null };
  }

  if (intent === "verify") {
    const email = parseEmail(prev.email);
    if (!email.ok) return { step: "email", email: "", error: "errEmail" };
    const code = parseOtp(fd.get("code"));
    if (!code.ok) return { ...prev, error: code.error };
    const supabase = await getSupabaseServer();
    const { data, error } = await supabase.auth.verifyOtp({ email: email.email, token: code.code, type: "email" });
    if (error || !data.user) return { ...prev, error: "errCodeWrong" };
    const { data: profile } = await supabase.from("profiles").select("onboarded_at").eq("id", data.user.id).maybeSingle();
    redirect(profile?.onboarded_at ? next : "/onboarding");
  }
  return prev;
}

export async function signOut(): Promise<void> {
  const supabase = await getSupabaseServer();
  await supabase.auth.signOut();
  redirect("/");
}
