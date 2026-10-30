"use server";

import { redirect } from "next/navigation";
import { getSupabaseServer } from "@/lib/supabaseServer";
import { confirmUrl } from "@/lib/auth/confirmUrl";
import { safeNextPath } from "@/lib/validation/profile";

/** "Continue with Google": Supabase sends the student to Google and back to /auth/confirm, then to `next`. */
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
