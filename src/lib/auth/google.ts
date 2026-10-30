"use server";

import { redirect } from "next/navigation";
import { getSupabaseServer } from "@/lib/supabaseServer";
import { confirmUrl } from "@/lib/auth/confirmUrl";
import { safeNextPath } from "@/lib/validation/profile";
import { APP_CALLBACK } from "@/lib/auth/appLink";


/** "Continue with Google" on the web: Supabase sends the student to Google and back to /auth/confirm, then `next`. */
export async function startGoogle(fd: FormData): Promise<void> {
  const next = safeNextPath(fd.get("next"));
  const supabase = await getSupabaseServer();
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: { redirectTo: await confirmUrl(next) },
  });
  if (error || !data.url) redirect("/login?error=link");
  redirect(data.url);
}

/**
 * Android app: the same sign-in, but Google returns to the app's link. The PKCE verifier is saved as a cookie in the
 * app's web view (this server action sets it), so /auth/confirm can finish the sign-in when the app opens it.
 * Returns the Google URL for the app to open in a Custom Tab.
 */
export async function googleUrlForApp(): Promise<string | null> {
  const supabase = await getSupabaseServer();
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: { redirectTo: APP_CALLBACK, skipBrowserRedirect: true },
  });
  return error || !data.url ? null : data.url;
}
