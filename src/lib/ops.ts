import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { getSupabaseAdminServer } from "@/lib/supabaseServer";

/**
 * Self-healing switches (table ops_flags, migration 0051), set and cleared by the healer only. Reads are cached for
 * 30 seconds per server instance so the AI layer can check a switch on every call cheaply. A switch with an `until`
 * in the past counts as off.
 */
export type OpsFlag = "ai_saver" | "email_down";
export interface FlagState {
  on: boolean;
  value: Record<string, unknown>;
  reason: string | null;
  setAt: string | null;
  until: string | null;
}

const OFF: FlagState = { on: false, value: {}, reason: null, setAt: null, until: null };
const cache = new Map<OpsFlag, { at: number; state: FlagState }>();
const TTL = 30_000;

export async function flag(key: OpsFlag, db: SupabaseClient = getSupabaseAdminServer(), now = Date.now(), fresh = false): Promise<FlagState> {
  const c = cache.get(key);
  if (!fresh && c && now - c.at < TTL) return c.state;
  let state = OFF;
  try {
    const { data } = await db.from("ops_flags").select("value, reason, set_at, until").eq("key", key).maybeSingle();
    if (data && (!data.until || Date.parse(data.until as string) > now))
      state = { on: true, value: (data.value as Record<string, unknown>) ?? {}, reason: data.reason as string | null, setAt: data.set_at as string, until: data.until as string | null };
  } catch {
    state = OFF; // a missing table or a database hiccup never blocks the app
  }
  cache.set(key, { at: now, state });
  return state;
}

export async function setFlag(key: OpsFlag, reason: string, opts: { until?: Date; value?: Record<string, unknown> } = {}, db: SupabaseClient = getSupabaseAdminServer()): Promise<void> {
  const before = await flag(key, db);
  await db.from("ops_flags").upsert({ key, value: opts.value ?? {}, reason: reason.slice(0, 300), set_at: new Date().toISOString(), until: opts.until?.toISOString() ?? null });
  cache.delete(key);
  if (!before.on) await db.from("agent_events").insert({ student_id: null, agent: "healer", action: `${key}_on`, detail: { reason: reason.slice(0, 300), until: opts.until?.toISOString() ?? null } });
}

export async function clearFlag(key: OpsFlag, why: string, db: SupabaseClient = getSupabaseAdminServer()): Promise<void> {
  await db.from("ops_flags").delete().eq("key", key);
  cache.delete(key);
  await db.from("agent_events").insert({ student_id: null, agent: "healer", action: `${key}_off`, detail: { why } });
}
