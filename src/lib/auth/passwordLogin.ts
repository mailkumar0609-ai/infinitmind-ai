import "server-only";
import { getSupabaseAdminServer } from "@/lib/supabaseServer";
import { LOCK_MINUTES, MAX_LOGIN_FAILS } from "@/lib/validation/credentials";

/** Locked after MAX_LOGIN_FAILS wrong passwords in a row (migration 0031, table login_failures; service role only). */
export async function isLocked(who: string, now = new Date()): Promise<boolean> {
  const { data } = await getSupabaseAdminServer().from("login_failures").select("locked_until").eq("who", who).maybeSingle();
  return Boolean(data?.locked_until && new Date(data.locked_until) > now);
}

export async function recordLoginFailure(who: string, now = new Date()): Promise<void> {
  const db = getSupabaseAdminServer();
  const { data } = await db.from("login_failures").select("fails").eq("who", who).maybeSingle();
  const fails = (data?.fails ?? 0) + 1;
  const lock = fails >= MAX_LOGIN_FAILS;
  await db.from("login_failures").upsert({
    who,
    fails: lock ? 0 : fails,
    locked_until: lock ? new Date(now.getTime() + LOCK_MINUTES * 60_000).toISOString() : null,
    updated_at: now.toISOString(),
  });
}

export async function clearLoginFailures(who: string): Promise<void> {
  await getSupabaseAdminServer().from("login_failures").delete().eq("who", who);
}

/** The email of the account with this username, or null. Never sent to the browser. */
export async function emailForUsername(username: string): Promise<string | null> {
  const { data, error } = await getSupabaseAdminServer().rpc("email_for_login", { p_username: username });
  return error || typeof data !== "string" ? null : data;
}
