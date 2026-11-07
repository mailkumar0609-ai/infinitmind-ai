import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { getSupabaseAdminServer } from "@/lib/supabaseServer";
import { spendNow } from "@/lib/llmBudget";
import { ERROR_SPIKE, errorSummary } from "@/lib/errors";
import { alertAdmins, runJob } from "@/lib/agent/runs";
import { runDailyAgent } from "@/lib/agent/missions";
import { sendMissionReminders } from "@/lib/agent/notifications";
import { ensureWeeklyMock } from "@/lib/agent/weeklyMock";
import { sendPush } from "@/lib/push";
import { sendEmail } from "@/lib/email";
import { clearFlag, flag } from "@/lib/ops";
import { assess, indiaDay, newIssues, type Issue, type Level, type RunRow, type Snapshot } from "@/lib/agents/watchdog";

/**
 * Watchdog (src/lib/agents/watchdog.ts) at 08:05, 14:05 and 20:05 IST (pg_cron → /api/agent/watchdog): gathers what the
 * jobs did, repairs what is safe to repair (a missed missions job is run), records the result in agent_runs
 * (job "watchdog", shown on /admin/quality) and alerts the founder about NEW issues by push and e-mail (both, since one
 * of them may be the thing that is broken).
 */
export interface WatchdogResult {
  level: Level;
  issues: Issue[];
  repaired: string[];
  alerted: number;
}

const admins = () => (process.env.ADMIN_EMAILS ?? "").split(",").map((s) => s.trim().toLowerCase()).filter(Boolean);

async function snapshot(db: SupabaseClient, now: Date): Promise<Snapshot> {
  const since = new Date(now.getTime() - 36 * 3600_000).toISOString();
  const today = indiaDay(now);
  const dayStart = new Date(`${today}T00:00:00+05:30`).toISOString();
  const [{ data: runs }, { data: notify }, { count: busy }, spend, errors] = await Promise.all([
    db.from("agent_runs").select("job, started_at, ok, summary, error").gte("started_at", since).neq("job", "watchdog").order("started_at"),
    db.from("agent_events").select("action, detail, created_at").eq("agent", "notify").gte("created_at", new Date(now.getTime() - 14 * 86_400_000).toISOString()).order("created_at"),
    db.from("coordinator_messages").select("id", { count: "exact", head: true }).eq("msg_key", "coBusy").gte("created_at", dayStart),
    spendNow(db),
    errorSummary(24, now),
  ]);
  const events = (notify ?? []) as { action: string; detail: { message?: string } | null; created_at: string }[];
  const byDay = new Map<string, { sent: number; failed: number }>();
  for (const e of events) {
    const d = indiaDay(new Date(e.created_at));
    const v = byDay.get(d) ?? { sent: 0, failed: 0 };
    if (e.action === "reminder_sent") v.sent++;
    if (e.action === "reminder_failed") v.failed++;
    byDay.set(d, v);
  }
  let failingDays = 0;
  for (let i = 0; i < 14; i++) {
    const v = byDay.get(indiaDay(new Date(now.getTime() - i * 86_400_000)));
    if (v && v.failed > 0 && v.sent === 0) failingDays++;
    else if (i > 0 || v) break;
  }
  const todayV = byDay.get(today) ?? { sent: 0, failed: 0 };
  const lastError = events.filter((e) => e.action === "reminder_failed").at(-1)?.detail?.message ?? null;
  return {
    now,
    runs: ((runs ?? []) as { job: string; started_at: string; ok: boolean; summary: unknown; error: string | null }[]).map((r): RunRow => ({ job: r.job, startedAt: r.started_at, ok: r.ok, summary: r.summary, error: r.error })),
    reminders: { sentToday: todayV.sent, failedToday: todayV.failed, lastError, failingDays },
    coordinatorBusyToday: busy ?? 0,
    spend: { state: spend.state, pct: spend.pct },
    errorsLast24h: errors.count,
    errorSpike: ERROR_SPIKE,
    modes: await (async () => {
      const [e, a] = await Promise.all([flag("email_down", db, Date.now(), true), flag("ai_saver", db, Date.now(), true)]);
      return { emailDown: e.on ? { since: e.setAt ?? now.toISOString(), reason: e.reason } : null, aiSaver: a.on ? { until: a.until } : null };
    })(),
  };
}

/** Self-healing step: once a day (the morning check) a test e-mail to the founder decides whether e-mail is back. */
async function probeEmail(db: SupabaseClient, now: Date): Promise<string | null> {
  const e = await flag("email_down", db, Date.now(), true);
  if (!e.on) return null;
  const hourIST = new Date(now.getTime() + 5.5 * 3600_000).getUTCHours();
  if (hourIST >= 11) return null; // once a day, at the 08:05 check
  const to = admins()[0];
  if (!to) return null;
  const r = await sendEmail({ to, subject: "[InfiniteMind AI] E-mail check", text: "Daily check by the self-healing agent: if you can read this, e-mail works again and reminders by e-mail are back on." });
  if (!r.ok) return null;
  await clearFlag("email_down", "the daily test e-mail went through", db);
  return "E-mail works again (test e-mail delivered): reminders and consent e-mails are back on.";
}

/** Push to the founder's phones/browsers (admins who turned reminders on). */
async function pushAdmins(db: SupabaseClient, title: string, body: string): Promise<number> {
  const emails = admins();
  if (!emails.length) return 0;
  const { data } = await db.auth.admin.listUsers({ perPage: 1000 });
  const ids = (data?.users ?? []).filter((u) => u.email && emails.includes(u.email.toLowerCase())).map((u) => u.id);
  if (!ids.length) return 0;
  const { data: subs } = await db.from("push_subscriptions").select("endpoint, p256dh, auth").in("student_id", ids);
  let sent = 0;
  for (const s of (subs ?? []) as { endpoint: string; p256dh: string; auth: string }[]) {
    if ((await sendPush(s, { title, body, url: "/admin/quality", tag: "watchdog" }).catch(() => "failed")) === "ok") sent++;
  }
  return sent;
}

export async function runWatchdog(db: SupabaseClient = getSupabaseAdminServer(), now = new Date()): Promise<WatchdogResult> {
  const repaired: string[] = [];
  const back = await probeEmail(db, now).catch(() => null);
  if (back) repaired.push(back);
  let s = await snapshot(db, now);
  let { level, issues } = assess(s);
  if (issues.some((i) => i.autoFix === "run_daily" || i.autoFix === "retry_missions")) {
    const missed = issues.some((i) => i.autoFix === "run_daily");
    await runJob("daily", async () => {
      const weeklyMock = await ensureWeeklyMock();
      const missions = await runDailyAgent();
      const reminders = await sendMissionReminders();
      return { weeklyMock, missions, reminders, by: "watchdog" };
    });
    repaired.push(missed ? "Ran today's missions job, which had not run." : "Retried the missions that had failed.");
    s = await snapshot(db, new Date());
    ({ level, issues } = assess(s));
  }
  const { data: prev } = await db.from("agent_runs").select("summary").eq("job", "watchdog").order("started_at", { ascending: false }).limit(1).maybeSingle();
  const prevIds = ((prev?.summary as { issues?: { id: string }[] } | null)?.issues ?? []).map((i) => i.id);
  const fresh = newIssues(issues, prevIds);
  let alerted = 0;
  if (fresh.length) {
    const title = `${fresh.some((i) => i.level === "critical") ? "Needs you" : "Heads-up"}: ${fresh[0].title}${fresh.length > 1 ? ` (+${fresh.length - 1})` : ""}`;
    const text = fresh.map((i) => `${i.level.toUpperCase()}: ${i.title}\n${i.detail}\nFix: ${i.fix}`).join("\n\n");
    alerted = await pushAdmins(db, title, fresh.map((i) => i.title).join(" · ").slice(0, 180));
    await alertAdmins(title, `${text}\n\n${repaired.length ? `Already done: ${repaired.join(" ")}\n\n` : ""}Full status: /admin/quality`);
  }
  return { level, issues, repaired, alerted };
}

/** The latest check, for /admin/quality. */
export async function latestWatchdog(db: SupabaseClient = getSupabaseAdminServer()): Promise<{ at: string; result: WatchdogResult } | null> {
  const { data } = await db.from("agent_runs").select("started_at, summary").eq("job", "watchdog").order("started_at", { ascending: false }).limit(1).maybeSingle();
  return data?.summary ? { at: data.started_at as string, result: data.summary as WatchdogResult } : null;
}
