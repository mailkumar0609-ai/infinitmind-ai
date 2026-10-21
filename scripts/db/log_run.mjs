// Record one job run in agent_runs (used by GitHub Actions when a step fails, so alerts and the weekly digest see it).
// usage: node scripts/db/log_run.mjs <job> <ok:true|false> [message]
import { createClient } from "@supabase/supabase-js";

const [job, ok, ...msg] = process.argv.slice(2);
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!job || !url || !key) process.exit(0);
const db = createClient(url, key, { auth: { persistSession: false } });
const { error } = await db
  .from("agent_runs")
  .insert({ job, ok: ok === "true", finished_at: new Date().toISOString(), error: ok === "true" ? null : msg.join(" ").slice(0, 1000) || "failed" });
if (error) console.error(error.message);
