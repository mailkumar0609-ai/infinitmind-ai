import { runContentAgent } from "@/lib/agent/content";
import { runJob } from "@/lib/agent/runs";

export const maxDuration = 300;

/** Runs the Content Agent on demand (it also runs inside the daily cron). Logged; protected by CRON_SECRET. */
export async function GET(request: Request): Promise<Response> {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return new Response("Unauthorized", { status: 401 });
  }
  const r = await runJob("content", runContentAgent);
  return Response.json(r, { headers: { "Cache-Control": "no-store" } });
}
