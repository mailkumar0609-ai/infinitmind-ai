import { getSupabaseAdminServer } from "@/lib/supabaseServer";
import { emailConfigured } from "@/lib/email";
import { llmConfigured } from "@/lib/llm";

/**
 * Uptime check for monitoring (e.g. an uptime service pinging /api/health every few minutes).
 * Reports only whether the app is configured and the database answers; never any data. `email` (parent consent
 * and reminders can be sent) and `cron` (CRON_SECRET set, so the daily jobs can run) are shown for the setup check
 * but do not make the app "down". `ai` says whether an AI key and model are set, and `aiProvider` which provider
 * (never the key or the model name).
 */
export async function GET(): Promise<Response> {
  const configured = Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY && process.env.SUPABASE_SERVICE_ROLE_KEY,
  );
  let database = false;
  if (configured) {
    try {
      const { error } = await getSupabaseAdminServer().from("chapters").select("id", { head: true, count: "exact" }).limit(1);
      database = !error;
    } catch {
      database = false;
    }
  }
  const ok = configured && database;
  return Response.json(
    { ok, configured, database, email: emailConfigured(), cron: Boolean(process.env.CRON_SECRET), ai: llmConfigured(), aiProvider: process.env.LLM_PROVIDER ?? "anthropic", time: new Date().toISOString() },
    { status: ok ? 200 : 503, headers: { "Cache-Control": "no-store" } },
  );
}
