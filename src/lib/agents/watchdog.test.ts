import { describe, expect, it } from "vitest";
import { assess, newIssues, type RunRow, type Snapshot } from "./watchdog";

const at = (ist: string) => new Date(`${ist}+05:30`);
const run = (job: string, ist: string, ok = true, summary: unknown = {}, error: string | null = null): RunRow => ({ job, startedAt: at(ist).toISOString(), ok, summary, error });
const healthy = (now = "2026-11-07T08:05:00"): Snapshot => ({
  now: at(now),
  runs: [run("daily", "2026-11-07T06:49:00", true, { missions: { created: 5, failed: 0 } }), run("outreach", "2026-11-07T07:35:00")],
  reminders: { sentToday: 5, failedToday: 0, lastError: null, failingDays: 0 },
  coordinatorBusyToday: 0,
  spend: { state: "ok", pct: 20 },
  errorsLast24h: 0,
  errorSpike: 50,
});

describe("watchdog", () => {
  it("a healthy morning is ok", () => {
    expect(assess(healthy())).toEqual({ level: "ok", issues: [] });
  });
  it("missions job missing after 8 am → critical, repaired by running it", () => {
    const s = { ...healthy(), runs: [run("outreach", "2026-11-07T07:35:00")] };
    const r = assess(s);
    expect(r.level).toBe("critical");
    expect(r.issues[0]).toMatchObject({ id: "daily_missing", autoFix: "run_daily" });
    expect(assess({ ...s, now: at("2026-11-07T07:30:00") }).issues.find((i) => i.id === "daily_missing")).toBeUndefined();
  });
  it("e-mails refused with no success → critical with the mail server's reason and the days in a row", () => {
    const r = assess({ ...healthy(), reminders: { sentToday: 0, failedToday: 5, lastError: "Invalid login: 535", failingDays: 8 } });
    expect(r.issues[0]).toMatchObject({ id: "email_failing", level: "critical" });
    expect(r.issues[0].detail).toContain("8 days in a row");
    expect(r.issues[0].detail).toContain("535");
  });
  it("AI out of quota: students told 'try later' or a job refused for quota → warning", () => {
    expect(assess({ ...healthy(), coordinatorBusyToday: 2 }).issues[0].id).toBe("ai_quota");
    const quota = run("content", "2026-11-07T06:49:59", true, { generation: { why: ["429 You exceeded your current quota"] } });
    expect(assess({ ...healthy(), runs: [...healthy().runs, quota] }).issues[0].id).toBe("ai_quota");
  });
  it("AI account out of credit, even when the job says ok → critical with the fix", () => {
    const lessons = run("lessons", "2026-11-07T07:50:00", true, { results: [{ status: "layer stopped: LLM request failed: 400 Your credit balance is too low to access the Anthropic API." }] });
    const r = assess({ ...healthy(), runs: [...healthy().runs, lessons] });
    expect(r.level).toBe("critical");
    expect(r.issues.map((i) => i.id)).toContain("ai_no_credit");
    // an old failure (more than 12 hours ago) no longer counts
    const old = run("lessons", "2026-11-06T09:00:00", true, { results: [{ status: "Your credit balance is too low" }] });
    expect(assess({ ...healthy(), runs: [...healthy().runs, old] }).issues.map((i) => i.id)).not.toContain("ai_no_credit");
  });
  it("scheduler silent for over 3 hours → critical", () => {
    expect(assess({ ...healthy("2026-11-07T14:05:00") }).issues.map((i) => i.id)).toContain("cron_stale");
  });
  it("budget and failed jobs", () => {
    expect(assess({ ...healthy(), spend: { state: "stopped", pct: 100 } }).level).toBe("critical");
    expect(assess({ ...healthy(), spend: { state: "warning", pct: 85 } }).issues[0].id).toBe("budget_high");
    const f = assess({ ...healthy(), runs: [...healthy().runs, run("solutions", "2026-11-07T03:00:00", false, {}, "boom")] });
    expect(f.issues[0]).toMatchObject({ id: "job_failed_solutions", detail: "boom" });
  });
  it("self-healing switches are reported (e-mail down: push only; AI saver until the reset)", () => {
    const r = assess({ ...healthy(), modes: { emailDown: { since: "2026-11-07T01:19:00Z", reason: "Invalid login" }, aiSaver: { until: "2026-11-07T08:00:00Z" } } });
    expect(r.issues.map((i) => i.id)).toEqual(["email_failing", "ai_quota"]);
    expect(r.issues[0].title).toContain("push only");
    expect(r.issues[1].detail).toContain("1:30");
  });
  it("missions that failed for some students are retried", () => {
    const s = { ...healthy(), runs: [run("daily", "2026-11-07T06:49:00", true, { missions: { failed: 2 } }), run("outreach", "2026-11-07T07:35:00")] };
    expect(assess(s).issues[0]).toMatchObject({ id: "daily_partial", autoFix: "retry_missions" });
  });
  it("alerts only for new issues", () => {
    const r = assess({ ...healthy(), coordinatorBusyToday: 1, spend: { state: "warning", pct: 90 } });
    expect(newIssues(r.issues, ["ai_quota"]).map((i) => i.id)).toEqual(["budget_high"]);
  });
});
