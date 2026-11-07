import { runWatchdog } from "@/lib/agent/watchdogServer";
import { getSupabaseAdminServer } from "@/lib/supabaseServer";

export const maxDuration = 300;

/** Watchdog at 08:05, 14:05, 20:05 IST (pg_cron, migration 0050). Bearer NUDGE_SECRET or CRON_SECRET. */
async function handle(request: Request): Promise<Response> {
  const auth = request.headers.get("authorization");
  const ok = [process.env.NUDGE_SECRET, process.env.CRON_SECRET].some((s) => !!s && auth === `Bearer ${s}`);
  if (!ok) return new Response("Unauthorized", { status: 401 });
  const started = new Date().toISOString();
  const db = getSupabaseAdminServer();
  try {
    const r = await runWatchdog(db);
    await db.from("agent_runs").insert({ job: "watchdog", started_at: started, finished_at: new Date().toISOString(), ok: r.level !== "critical", summary: r, error: r.issues.filter((i) => i.level === "critical").map((i) => i.title).join("; ") || null });
    return Response.json(r, { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    const error = (e instanceof Error ? e.message : String(e)).slice(0, 500);
    await db.from("agent_runs").insert({ job: "watchdog", started_at: started, finished_at: new Date().toISOString(), ok: false, error });
    return Response.json({ error }, { status: 500 });
  }
}

export const GET = handle;
export const POST = handle;
