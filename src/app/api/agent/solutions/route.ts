import { runSolutions } from "@/lib/agent/solutionsServer";
import { runJob } from "@/lib/agent/runs";

export const maxDuration = 300;

/**
 * Every 10 minutes (Supabase pg_cron, migration 0046) until every live Physics and Chemistry question has a checked
 * worked solution (src/lib/agents/solutions.ts). Protected by NUDGE_SECRET (or CRON_SECRET) as a Bearer token.
 */
async function handle(request: Request): Promise<Response> {
  const auth = request.headers.get("authorization");
  const ok = [process.env.NUDGE_SECRET, process.env.CRON_SECRET].some((s) => !!s && auth === `Bearer ${s}`);
  if (!ok) return new Response("Unauthorized", { status: 401 });
  const r = await runJob("solutions", () => runSolutions());
  return Response.json(r, { headers: { "Cache-Control": "no-store" } });
}

export const GET = handle;
export const POST = handle;
