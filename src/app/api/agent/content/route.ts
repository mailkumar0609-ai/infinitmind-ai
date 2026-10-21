import { runContentAgent } from "@/lib/agent/content";

export const maxDuration = 300;

/** Runs the Content Agent on demand (it also runs inside the daily cron). Protected by CRON_SECRET. */
export async function GET(request: Request): Promise<Response> {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return new Response("Unauthorized", { status: 401 });
  }
  return Response.json({ ok: true, ...(await runContentAgent()) }, { headers: { "Cache-Control": "no-store" } });
}
