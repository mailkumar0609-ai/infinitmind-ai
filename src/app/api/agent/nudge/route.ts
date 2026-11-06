import { runOutreach } from "@/lib/agent/outreachServer";
import { runJob } from "@/lib/agent/runs";

export const maxDuration = 300;

/**
 * Every hour (Supabase pg_cron + pg_net, migration 0044): the outreach agent decides, per student, whether one short
 * message would help right now, and sends it (push, else email for the important kinds). Protected by NUDGE_SECRET
 * (or CRON_SECRET) as a Bearer token.
 */
async function handle(request: Request): Promise<Response> {
  const auth = request.headers.get("authorization");
  const ok = [process.env.NUDGE_SECRET, process.env.CRON_SECRET].some((s) => !!s && auth === `Bearer ${s}`);
  if (!ok) return new Response("Unauthorized", { status: 401 });
  const r = await runJob("outreach", () => runOutreach());
  return Response.json(r, { headers: { "Cache-Control": "no-store" } });
}

export const GET = handle;
export const POST = handle;
