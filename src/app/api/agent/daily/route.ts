import { runDailyAgent } from "@/lib/agent/missions";

/**
 * Scheduled every morning (vercel.json → crons, 06:00 IST): the Study Agent prepares today's mission for every
 * recently active student who may be tracked. Protected by CRON_SECRET (Vercel sends it as a Bearer token).
 */
export async function GET(request: Request): Promise<Response> {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return new Response("Unauthorized", { status: 401 });
  }
  const counts = await runDailyAgent();
  return Response.json({ ok: true, ...counts }, { headers: { "Cache-Control": "no-store" } });
}
