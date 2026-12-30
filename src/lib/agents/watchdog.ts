/**
 * Watchdog — checks that the automation actually did its job, three times a day, so a silent failure (reminder
 * e-mails refused for 8 days, the AI's daily quota used up overnight) is caught within hours instead of by chance.
 * Pure: the server gathers a Snapshot, this decides. Each issue says what broke, why it matters, and the fix; an issue
 * marked autoFix is repaired by the server itself (only safe, repeatable actions).
 */
export interface RunRow {
  job: string;
  startedAt: string;
  ok: boolean;
  summary: unknown;
  error: string | null;
}

export interface Snapshot {
  /** India time now */
  now: Date;
  /** agent_runs of the last 36 hours */
  runs: RunRow[];
  reminders: { sentToday: number; failedToday: number; lastError: string | null; failingDays: number };
  /** students who got the coordinator's "busy" reply today (the AI could not answer them) */
  coordinatorBusyToday: number;
  spend: { state: "ok" | "warning" | "stopped" | string; pct: number };
  errorsLast24h: number;
  errorSpike: number;
  /** self-healing switches now on (ops_flags) */
  modes?: { emailDown?: { since: string; reason: string | null } | null; aiSaver?: { until: string | null } | null };
}

export type Level = "ok" | "warning" | "critical";

export interface Issue {
  id: string;
  level: Exclude<Level, "ok">;
  title: string;
  detail: string;
  fix: string;
  autoFix?: "run_daily" | "retry_missions";
}

const IST = 5.5 * 3600_000;
export const indiaDay = (d: Date) => new Date(d.getTime() + IST).toISOString().slice(0, 10);
const indiaHour = (d: Date) => new Date(d.getTime() + IST).getUTCHours();
const NO_CREDIT = /credit balance is too low|LLM request failed: 402|insufficient credits/i;
const QUOTA =/exceeded your current quota|quota|429|rate limit|AI service busy/i;

export function assess(s: Snapshot): { level: Level; issues: Issue[] } {
  const issues: Issue[] = [];
  const today = indiaDay(s.now);
  const hour = indiaHour(s.now);
  const ranToday = (job: string) => s.runs.filter((r) => r.job === job && indiaDay(new Date(r.startedAt)) === today);
  const hoursSince = (job: string) => {
    const t = Math.max(...s.runs.filter((r) => r.job === job).map((r) => Date.parse(r.startedAt)), 0);
    return t ? (s.now.getTime() - t) / 3600_000 : Infinity;
  };

  // 1. the morning missions job (06:49 IST)
  if (hour >= 8) {
    const daily = ranToday("daily");
    if (!daily.length)
      issues.push({ id: "daily_missing", level: "critical", title: "Today's missions were not made", detail: "The 6:49 am job did not run, so students open Today without a mission.", fix: "The watchdog runs the job now. If it keeps happening, check the Vercel cron in vercel.json.", autoFix: "run_daily" });
    else {
      const m = (daily.at(-1)!.summary as { missions?: { failed?: number } } | null)?.missions;
      if (m?.failed) issues.push({ id: "daily_partial", level: "warning", title: `${m.failed} mission(s) could not be made today`, detail: "Some students have no mission today.", fix: "The watchdog retries them now; if they fail again, see agent_runs (job daily) and the app errors in /admin/business.", autoFix: "retry_missions" });
    }
  }

  // 2. the hourly outreach call proves pg_cron and the app are reachable
  if (hoursSince("outreach") > 3)
    issues.push({ id: "cron_stale", level: "critical", title: "Scheduled jobs have stopped", detail: `The hourly reminder check last ran ${Number.isFinite(hoursSince("outreach")) ? `${Math.round(hoursSince("outreach"))} hours ago` : "more than 36 hours ago"}. The database's scheduler or the app may be down.`, fix: "Supabase → Database → Cron jobs: check the run history; check the site is up and NUDGE_SECRET matches the Vault secret." });

  // 3. reminder e-mails (the healer may already have switched e-mail off: push only)
  if (s.modes?.emailDown)
    issues.push({ id: "email_failing", level: "critical", title: "E-mail is down: reminders go by push only", detail: `Since ${new Date(s.modes.emailDown.since).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "medium", timeStyle: "short" })} the mail server refuses (${s.modes.emailDown.reason ?? "no reason given"}). The healer stopped e-mail attempts; parent-consent requests are paused and students are told why. It tests e-mail once a day and switches it back on by itself.`, fix: "Renew the e-mail password: create a new Gmail app password and update SMTP_PASS in Vercel, then redeploy." });
  else if (s.reminders.failedToday > 0 && s.reminders.sentToday === 0)
    issues.push({ id: "email_failing", level: "critical", title: "Reminder e-mails are not being delivered", detail: `${s.reminders.failedToday} failed today${s.reminders.failingDays > 1 ? `, failing ${s.reminders.failingDays} days in a row` : ""}. The mail server said: ${s.reminders.lastError ?? "no reason given"}. Parental-consent e-mails use the same mail account.`, fix: "Renew the e-mail password: create a new Gmail app password and update SMTP_PASS in Vercel, then redeploy." });

  // 3b. the AI provider refuses every call because the account has no credit (a job can still report "ok" then)
  const noCredit = s.runs.some((r) => Date.parse(r.startedAt) > s.now.getTime() - 12 * 3600_000 && NO_CREDIT.test(JSON.stringify(r.summary ?? "") + (r.error ?? "")));
  if (noCredit)
    issues.push({ id: "ai_no_credit", level: "critical", title: "AI account is out of credit: lessons and AI features are failing", detail: "The AI provider says the account has no credit left. Nothing is being written and students may get no AI answers.", fix: "On OpenRouter: openrouter.ai → Credits, add credit. On Anthropic: console.anthropic.com → Plans & Billing: add credit to the organization that owns ANTHROPIC_API_KEY (or put a key from the funded organization in Vercel and redeploy)." });

  // 4. the AI's daily allowance
  const quotaHit = s.runs.some((r) => indiaDay(new Date(r.startedAt)) === today && QUOTA.test(JSON.stringify(r.summary ?? "") + (r.error ?? "")) && /quota/i.test(JSON.stringify(r.summary ?? "") + (r.error ?? "")));
  if (s.modes?.aiSaver)
    issues.push({ id: "ai_quota", level: "warning", title: "AI saver is on: the daily AI allowance ran out", detail: `Background AI (solutions, checks, question writing) is paused and students use the backup model until ${s.modes.aiSaver.until ? new Date(s.modes.aiSaver.until).toLocaleTimeString("en-IN", { timeZone: "Asia/Kolkata", hour: "numeric", minute: "2-digit" }) : "the reset"} IST. It switches off by itself.`, fix: "Nothing needed today. If it happens often: lower NIGHT_AI_CALLS or use a paid AI key." });
  else if (s.coordinatorBusyToday > 0 || quotaHit)
    issues.push({ id: "ai_quota", level: "warning", title: "The AI ran out of its daily allowance", detail: `${s.coordinatorBusyToday ? `${s.coordinatorBusyToday} student message(s) got "try again later". ` : ""}${quotaHit ? "A job was refused by the AI provider for quota. " : ""}Gemini's free tier resets at about 1:30 pm IST.`, fix: "Lower NIGHT_AI_CALLS, or move to a paid AI key (Gemini paid tier or Bedrock) for students' daytime use." });

  // 5. money
  if (s.spend.state === "stopped") issues.push({ id: "budget_stopped", level: "critical", title: "AI budget reached: AI features are off", detail: `This month's AI use is at ${Math.round(s.spend.pct)}% of the budget.`, fix: "Raise LLM_MONTHLY_TOKEN_BUDGET / LLM_MONTHLY_BUDGET_USD in Vercel, or wait for the 1st." });
  else if (s.spend.pct >= 80) issues.push({ id: "budget_high", level: "warning", title: `AI budget at ${Math.round(s.spend.pct)}%`, detail: "AI features stop at 100% for the rest of the month.", fix: "Check /admin/business (AI spend) and raise the budget if needed." });

  // 6. app errors
  if (s.errorsLast24h >= s.errorSpike) issues.push({ id: "errors_spike", level: "warning", title: `${s.errorsLast24h} app errors in 24 hours`, detail: "Students are hitting errors.", fix: "See /admin/business (errors by page)." });

  // 7. any job that reported a failure today (not already explained above)
  const failed = s.runs.filter((r) => !r.ok && indiaDay(new Date(r.startedAt)) === today);
  for (const job of new Set(failed.map((r) => r.job))) {
    if (job === "daily" && issues.some((i) => i.id.startsWith("daily"))) continue;
    const last = failed.filter((r) => r.job === job).at(-1)!;
    issues.push({ id: `job_failed_${job}`, level: "warning", title: `The ${job} job failed today`, detail: (last.error ?? "no error text").slice(0, 300), fix: "It runs again at its next time; if it fails again, see agent_runs for the full error." });
  }

  const level: Level = issues.some((i) => i.level === "critical") ? "critical" : issues.length ? "warning" : "ok";
  return { level, issues };
}

/** Alert only for issues that were not already reported in the previous check (no nagging). */
export function newIssues(now: Issue[], previousIds: string[]): Issue[] {
  const prev = new Set(previousIds);
  return now.filter((i) => !prev.has(i.id));
}
