import { runTrapsAtNight } from "@/lib/agent/trapServer";
import { runJob } from "@/lib/agent/runs";

export const maxDuration = 300;

/**
 * At night (Supabase pg_cron, migration 0056): builds the NEET mistake map — the idea each past question tests and why
 * students pick each wrong option (src/lib/agent/trapServer.ts), checked by code and a second AI. Its own allowance
 * (TRAP_NIGHT_CALLS). Protected by NUDGE_SECRET (or CRON_SECRET) as a Bearer token.
 */
async function handle(request: Request): Promise<Response> {
  const auth = request.headers.get("authorization");
  const ok = [process.env.NUDGE_SECRET, process.env.CRON_SECRET].some((s) => !!s && auth === `Bearer ${s}`);
  if (!ok) return new Response("Unauthorized", { status: 401 });
  const r = await runJob("traps", () => runTrapsAtNight());
  return Response.json(r, { headers: { "Cache-Control": "no-store" } });
}

export const GET = handle;
export const POST = handle;
