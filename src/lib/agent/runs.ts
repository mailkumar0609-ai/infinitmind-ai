import "server-only";
import { llmConfigured } from "@/lib/llm";
import { ERROR_SPIKE, errorSummary } from "@/lib/errors";
import { getSupabaseAdminServer } from "@/lib/supabaseServer";
import { sendEmail } from "@/lib/email";
import { activeModels, modelsFor } from "@/lib/models";
import { monthlyBudget, tokensThisMonth } from "@/lib/llmBudget";

/**
 * Self-monitoring for the scheduled jobs (no one has to watch dashboards):
 *  - runJob(): every cron run is logged in agent_runs; a crash, or a step that reports an error, emails the admins
 *    (ADMIN_EMAILS) at once.
 *  - founderDigest(): one weekly email with what the system did, what failed, AI spend, and a short "Needs you" list.
 */

const DAY = 86_400_000;
const admins = () =>
  (process.env.ADMIN_EMAILS ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);

export async function alertAdmins(subject: string, text: string): Promise<void> {
  for (const to of admins()) {
    try {
      await sendEmail({ to, subject: `[InfiniteMind AI] ${subject}`, text });
    } catch (e) {
      console.error("[alert] email failed", e instanceof Error ? e.message : e);
    }
  }
}

/** Step errors reported inside a summary ({ step: { error } }), so a partly failed run still raises an alert. */
export function stepErrors(summary: unknown): string[] {
  if (!summary || typeof summary !== "object") return [];
  const out: string[] = [];
  const walk = (v: unknown, path: string, depth: number) => {
    if (!v || typeof v !== "object" || depth > 3) return;
    for (const [k, x] of Object.entries(v as Record<string, unknown>)) {
      if (k === "error" && typeof x === "string" && x) out.push(`${path || "job"}: ${x}`);
      else walk(x, path ? `${path}.${k}` : k, depth + 1);
    }
  };
  walk(summary, "", 0);
  return out;
}

/** Benign "errors" that are not worth an alert (e.g. nothing to do without an API key). */
const QUIET = [/no budget or no API key/i];

export async function runJob<T>(job: string, fn: () => Promise<T>): Promise<{ ok: boolean; result?: T; error?: string }> {
  const db = getSupabaseAdminServer();
  const started = new Date().toISOString();
  try {
    const result = await fn();
    const problems = stepErrors(result).filter((p) => !QUIET.some((q) => q.test(p)));
    await db.from("agent_runs").insert({ job, started_at: started, finished_at: new Date().toISOString(), ok: problems.length === 0, summary: result as object, error: problems.join("; ").slice(0, 1000) || null });
    if (problems.length) await alertAdmins(`${job} job: ${problems.length} step(s) failed`, `The ${job} job finished, but:\n\n- ${problems.join("\n- ")}\n\nEverything else ran. Details: /admin/quality and the agent_runs table.`);
    return { ok: problems.length === 0, result };
  } catch (e) {
    const error = (e instanceof Error ? e.message : String(e)).slice(0, 1000);
    await db.from("agent_runs").insert({ job, started_at: started, finished_at: new Date().toISOString(), ok: false, error });
    await alertAdmins(`${job} job FAILED`, `The ${job} job stopped with an error:\n\n${error}\n\nIt will run again at its next scheduled time.`);
    return { ok: false, error };
  }
}

type Run = { job: string; ok: boolean | null; started_at: string; error: string | null };

/**
 * Did the daily job run often enough? Counts only the days since it first ran (a new deployment is not "failing"),
 * up to 7, and allows two missed days. Returns the line for the digest, or null.
 */
export function dailyJobProblem(okRuns: number, firstRunAt: string | undefined, now: Date): string | null {
  if (!firstRunAt) return "The daily job has never run. Check the Vercel deployment, its cron jobs and CRON_SECRET.";
  const days = Math.min(7, Math.floor((now.getTime() - Date.parse(firstRunAt)) / DAY) + 1);
  if (okRuns >= Math.max(1, days - 2)) return null;
  return `The daily job succeeded only ${okRuns} of the last ${days} days. Check the Vercel deployment and CRON_SECRET.`;
}

export interface Digest {
  subject: string;
  text: string;
  needsYou: string[];
}

/** Build the weekly founder digest (pure part is the formatting; the counts come from the database). */
export async function buildDigest(now = new Date()): Promise<Digest> {
  const db = getSupabaseAdminServer();
  const weekAgo = new Date(now.getTime() - 7 * DAY).toISOString();
  const head = { count: "exact" as const, head: true };
  const [runs, attempts, signups, qLive, qWeek, cardsLive, withdrawn, reports, models, used, lastPipeline] = await Promise.all([
    db.from("agent_runs").select("job, ok, started_at, error").gte("started_at", weekAgo).order("started_at", { ascending: false }).limit(500),
    db.from("attempts").select("student_id").not("submitted_at", "is", null).gte("submitted_at", weekAgo).limit(5000),
    db.from("profiles").select("id", head).gte("created_at", weekAgo),
    db.from("questions").select("id", head).eq("source", "generated").eq("status", "approved"),
    db.from("questions").select("id", head).eq("auto_approved", true).gte("created_at", weekAgo),
    db.from("line_cards").select("id", head).eq("status", "approved"),
    db.from("questions").select("id", head).gte("withdrawn_at", weekAgo),
    db.from("content_reports").select("id", head).is("resolved_at", null),
    activeModels(db),
    tokensThisMonth(db),
    db.from("agent_runs").select("started_at").like("job", "pipeline%").eq("ok", true).order("started_at", { ascending: false }).limit(1),
  ]);
  const { count: cardsWithdrawn } = await db.from("line_cards").select("id", head).gte("withdrawn_at", weekAgo);
  const errors = await errorSummary(24 * 7, now);
  const { data: firstDaily } = await db.from("agent_runs").select("started_at").eq("job", "daily").order("started_at").limit(1);
  const rs = (runs.data ?? []) as Run[];
  const byJob = new Map<string, { ok: number; bad: number }>();
  for (const r of rs) {
    const j = byJob.get(r.job) ?? { ok: 0, bad: 0 };
    if (r.ok) j.ok++;
    else j.bad++;
    byJob.set(r.job, j);
  }
  const failures = rs.filter((r) => !r.ok).slice(0, 5);
  const students = new Set((attempts.data ?? []).map((a) => a.student_id as string)).size;
  const budget = monthlyBudget();
  const pipelineAt = lastPipeline.data?.[0]?.started_at as string | undefined;

  const needsYou: string[] = [];
  const dailyProblem = dailyJobProblem(byJob.get("daily")?.ok ?? 0, firstDaily?.[0]?.started_at as string | undefined, now);
  if (dailyProblem) needsYou.push(dailyProblem);
  if (!pipelineAt || now.getTime() - Date.parse(pipelineAt) > 10 * DAY) needsYou.push("The data pipeline has not published for over 10 days. Check GitHub → Actions → Data pipeline.");
  if (used >= 0.8 * budget) needsYou.push(`AI usage is at ${Math.round((100 * used) / budget)}% of this month's budget; automatic question writing stops at 100%.`);
  if (!llmConfigured()) needsYou.push("No AI key is set (ANTHROPIC_API_KEY or GEMINI_API_KEY, with LLM_MODEL), so no new questions or card checks are being made.");
  if (errors.count >= ERROR_SPIKE) needsYou.push(`${errors.count} server errors this week (most: ${errors.top.map(([p]) => p).join(", ")}). See the app_errors table.`);
  if ((reports.count ?? 0) >= 10) needsYou.push(`${reports.count} student reports are open (mostly handled automatically; see /admin/quality).`);

  const lines = [
    `InfiniteMind AI — weekly report (${now.toISOString().slice(0, 10)})`,
    "",
    "NEEDS YOU",
    ...(needsYou.length ? needsYou.map((n) => `- ${n}`) : ["- Nothing. Everything ran by itself."]),
    "",
    "JOBS (last 7 days)",
    ...[...byJob].map(([job, c]) => `- ${job}: ${c.ok} ok, ${c.bad} failed`),
    ...(failures.length ? ["Latest failures:", ...failures.map((f) => `  · ${f.started_at.slice(0, 16)} ${f.job}: ${(f.error ?? "").slice(0, 160)}`)] : []),
    `- Data pipeline last published: ${pipelineAt ? pipelineAt.slice(0, 10) : "never"}`,
    `- Server errors: ${errors.count}${errors.top.length ? ` (most: ${errors.top.map(([p, n]) => `${p} ${n}`).join(", ")})` : ""}`,
    "",
    "STUDENTS",
    `- Took a test this week: ${students}`,
    `- New sign-ups: ${signups.count ?? 0}`,
    "",
    "CONTENT (approved and withdrawn automatically)",
    `- Generated questions live: ${qLive.count ?? 0} (${qWeek.count ?? 0} new this week)`,
    `- Line cards live: ${cardsLive.count ?? 0}`,
    `- Taken back this week: ${withdrawn.count ?? 0} questions, ${cardsWithdrawn ?? 0} cards`,
    `- Open student reports: ${reports.count ?? 0}`,
    "",
    "AI USAGE",
    `- This month: ${used.toLocaleString("en-IN")} of ${budget.toLocaleString("en-IN")} tokens (${Math.round((100 * used) / budget)}%)`,
    "",
    "FORECAST MODELS IN USE",
    ...(["concept", "section", "line"] as const).map(
      (k) => `- ${{ concept: "Topics", section: "Sections", line: "Reading order" }[k]}: ${modelsFor(models, k).map((m) => `${m.group} ${m.model}`).join(" · ")} (NEET ${models[k].targetYear})`,
    ),
  ];
  return { subject: needsYou.length ? `Weekly report: ${needsYou.length} thing(s) need you` : "Weekly report: all good", text: lines.join("\n"), needsYou };
}

export async function founderDigest(): Promise<{ sent: number; needsYou: number }> {
  const d = await buildDigest();
  await alertAdmins(d.subject, d.text);
  return { sent: admins().length, needsYou: d.needsYou.length };
}
