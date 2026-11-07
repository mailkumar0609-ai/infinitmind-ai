import { runLessonsAtNight } from "@/lib/agent/lessonServer";
import { runJob } from "@/lib/agent/runs";

export const maxDuration = 300;

/**
 * At night (Supabase pg_cron, migration 0058): writes one lesson (the AI teacher's class content) per run, most-asked
 * chapters and sections first, through every lesson gate (src/lib/agent/lessonServer.ts). Its own allowance
 * (LESSON_NIGHT_CALLS). Protected by NUDGE_SECRET (or CRON_SECRET) as a Bearer token.
 */
async function handle(request: Request): Promise<Response> {
  const auth = request.headers.get("authorization");
  const ok = [process.env.NUDGE_SECRET, process.env.CRON_SECRET].some((s) => !!s && auth === `Bearer ${s}`);
  if (!ok) return new Response("Unauthorized", { status: 401 });
  const r = await runJob("lessons", () => runLessonsAtNight());
  return Response.json(r, { headers: { "Cache-Control": "no-store" } });
}

export const GET = handle;
export const POST = handle;
