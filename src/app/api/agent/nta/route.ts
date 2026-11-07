import { runNtaWatch } from "@/lib/agent/ntaServer";
import { runJob } from "@/lib/agent/runs";

export const maxDuration = 120;

/** NTA updates watcher, 09:05 and 17:05 IST (pg_cron, migration 0053). Bearer NUDGE_SECRET or CRON_SECRET. */
async function handle(request: Request): Promise<Response> {
  const auth = request.headers.get("authorization");
  const ok = [process.env.NUDGE_SECRET, process.env.CRON_SECRET].some((s) => !!s && auth === `Bearer ${s}`);
  if (!ok) return new Response("Unauthorized", { status: 401 });
  const r = await runJob("nta", () => runNtaWatch());
  return Response.json(r, { headers: { "Cache-Control": "no-store" } });
}

export const GET = handle;
export const POST = handle;
