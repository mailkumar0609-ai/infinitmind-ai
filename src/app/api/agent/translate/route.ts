import { runTranslationsAtNight } from "@/lib/agent/translateServer";
import { runJob } from "@/lib/agent/runs";

export const maxDuration = 300;

/**
 * At night (Supabase pg_cron, migration 0055): approved questions without Hindi are translated and checked twice
 * (src/lib/agent/translateServer.ts), newest papers and questions Hindi-medium students meet first. Its own daily
 * allowance (TRANSLATE_NIGHT_CALLS). Protected by NUDGE_SECRET (or CRON_SECRET) as a Bearer token.
 */
async function handle(request: Request): Promise<Response> {
  const auth = request.headers.get("authorization");
  const ok = [process.env.NUDGE_SECRET, process.env.CRON_SECRET].some((s) => !!s && auth === `Bearer ${s}`);
  if (!ok) return new Response("Unauthorized", { status: 401 });
  const r = await runJob("translate", () => runTranslationsAtNight());
  return Response.json(r, { headers: { "Cache-Control": "no-store" } });
}

export const GET = handle;
export const POST = handle;
