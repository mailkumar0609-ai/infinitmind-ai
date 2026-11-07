import { runDiagramGate } from "@/lib/agent/diagramServer";
import { runSheetsAtNight } from "@/lib/agent/sheetServer";
import { runJob } from "@/lib/agent/runs";

export const maxDuration = 300;

/**
 * At night (Supabase pg_cron, migration 0047): original NCERT-figure diagram questions pass the image gate or stay
 * drafts (src/lib/agent/diagramServer.ts). Protected by NUDGE_SECRET (or CRON_SECRET) as a Bearer token.
 */
async function handle(request: Request): Promise<Response> {
  const auth = request.headers.get("authorization");
  const ok = [process.env.NUDGE_SECRET, process.env.CRON_SECRET].some((s) => !!s && auth === `Bearer ${s}`);
  if (!ok) return new Response("Unauthorized", { status: 401 });
  const r = await runJob("diagrams", () => runDiagramGate());
  // the same night slot then writes revision sheets for the most-weighted chapters that have none yet
  const sheets = await runJob("sheets", () => runSheetsAtNight());
  return Response.json({ diagrams: r, sheets }, { headers: { "Cache-Control": "no-store" } });
}

export const GET = handle;
export const POST = handle;
