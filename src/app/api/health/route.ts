import { getSupabaseAdminServer } from "@/lib/supabaseServer";

/**
 * Uptime check for monitoring (e.g. an uptime service pinging /api/health every few minutes).
 * Reports only whether the app is configured and the database answers; never any data.
 */
export async function GET(): Promise<Response> {
  const configured = Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY && process.env.SUPABASE_SERVICE_ROLE_KEY,
  );
  let database = false;
  if (configured) {
    try {
      const { error } = await getSupabaseAdminServer().from("chapters").select("id", { head: true, count: "exact" }).limit(1);
      database = !error;
    } catch {
      database = false;
    }
  }
  const ok = configured && database;
  return Response.json(
    { ok, configured, database, time: new Date().toISOString() },
    { status: ok ? 200 : 503, headers: { "Cache-Control": "no-store" } },
  );
}
