import { runContentAgent } from "@/lib/agent/content";
import { runJob } from "@/lib/agent/runs";

export const maxDuration = 300;

/** Runs the Content Agent on demand (it also runs inside the daily cron). Logged; protected by CRON_SECRET (or NUDGE_SECRET). */
export async function GET(request: Request): Promise<Response> {
  const auth = request.headers.get("authorization");
  if (![process.env.CRON_SECRET, process.env.NUDGE_SECRET].some((s) => !!s && auth === `Bearer ${s}`)) {
    return new Response("Unauthorized", { status: 401 });
  }
  const r = await runJob("content", runContentAgent);
  return Response.json(r, { headers: { "Cache-Control": "no-store" } });
}
