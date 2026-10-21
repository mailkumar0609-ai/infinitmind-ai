import { runDailyAgent } from "@/lib/agent/missions";
import { sendMissionReminders } from "@/lib/agent/notifications";
import { ensureWeeklyMock } from "@/lib/agent/weeklyMock";
import { runContentAgent } from "@/lib/agent/content";
import { runJob } from "@/lib/agent/runs";

export const maxDuration = 300;

/**
 * Scheduled every morning (vercel.json → crons, 06:00 IST): the Study Agent prepares today's mission for every
 * recently active student who may be tracked, then emails the students who have reminders on. Then the Content
 * Agent checks new cards, withdraws items whose statistics look wrong and writes a few new questions (auto-approved
 * only when every quality check passes). Each part is logged (agent_runs); a failure emails the admins.
 * Protected by CRON_SECRET (Vercel sends it as a Bearer token).
 */
export async function GET(request: Request): Promise<Response> {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return new Response("Unauthorized", { status: 401 });
  }
  const study = await runJob("daily", async () => {
    const weeklyMock = await ensureWeeklyMock();
    const missions = await runDailyAgent();
    const reminders = await sendMissionReminders();
    return { weeklyMock, missions, reminders };
  });
  const content = await runJob("content", runContentAgent);
  return Response.json({ ok: study.ok && content.ok, study, content }, { headers: { "Cache-Control": "no-store" } });
}
