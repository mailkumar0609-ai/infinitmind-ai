import { runDailyAgent } from "@/lib/agent/missions";
import { sendMissionReminders } from "@/lib/agent/notifications";
import { ensureWeeklyMock } from "@/lib/agent/weeklyMock";

/**
 * Scheduled every morning (vercel.json → crons, 06:00 IST): the Study Agent prepares today's mission for every
 * recently active student who may be tracked, then emails the students who have reminders on.
 * Protected by CRON_SECRET (Vercel sends it as a Bearer token).
 */
export async function GET(request: Request): Promise<Response> {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return new Response("Unauthorized", { status: 401 });
  }
  const weeklyMock = await ensureWeeklyMock();
  const missions = await runDailyAgent();
  const reminders = await sendMissionReminders();
  return Response.json({ ok: true, weeklyMock, missions, reminders }, { headers: { "Cache-Control": "no-store" } });
}
