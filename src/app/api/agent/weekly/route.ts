import { sendParentReports } from "@/lib/agent/notifications";
import { founderDigest, runJob } from "@/lib/agent/runs";
import { snapshotPredictions } from "@/lib/agent/goal";

export const maxDuration = 300;

/**
 * Sunday 18:30 IST (vercel.json): weekly progress email to parents who gave consent, then the founder's weekly
 * digest (what ran, what failed, AI spend, what needs attention). Logged in agent_runs. Protected by CRON_SECRET.
 */
export async function GET(request: Request): Promise<Response> {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return new Response("Unauthorized", { status: 401 });
  }
  const parents = await runJob("weekly", sendParentReports);
  // Weekly Review agent: snapshot every student's predicted score for next week's comparison.
  const snapshot = await runJob("week-snapshot", () => snapshotPredictions());
  const digest = await founderDigest().catch((e: unknown) => ({ error: e instanceof Error ? e.message : String(e) }));
  return Response.json({ ok: parents.ok && snapshot.ok, parents, snapshot, digest }, { headers: { "Cache-Control": "no-store" } });
}
