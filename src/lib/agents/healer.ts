/**
 * Self-healing rules (pure, tested). The healer fixes only what is safe, reversible and checkable; every fix switches
 * itself off when the problem is gone. It never touches keys, passwords, billing, answer keys, content or code.
 *
 *   AI saver    a quota refusal from the AI provider ("exceeded your current quota") turns it on until the provider's
 *               daily reset (Gemini: midnight Pacific = 08:00 UTC in winter, 07:00 UTC in summer). While on, BACKGROUND
 *               work (solutions, checks, question writing, diagram checks) pauses and students' AI uses the backup
 *               model, which has its own daily allowance.
 *   Email down  repeated refusals from the mail server: reminders and nudges stop trying e-mail (push only), the profile
 *               says consent e-mails are paused, and one test e-mail a day decides when it is back.
 */
export const BACKGROUND_PURPOSES = /^(solutions|solutions-check|jee-solutions|neet-solutions|diagram-gate|diagram-check|generate|check-|card|lesson|explain-batch|sheet|translate|difficulty|note-audit|traps|links)/;

export const isBackground = (purpose: string) => BACKGROUND_PURPOSES.test(purpose);

/** An AI provider error that means "today's allowance is used up" (not a short burst that passes in a minute). */
export function isQuotaRefusal(message: string): boolean {
  return /\b429\b/.test(message) && /quota|RESOURCE_EXHAUSTED|per day|PerDay/i.test(message);
}

/** The provider's daily reset: next midnight in Los Angeles (handles summer time). */
export function nextQuotaReset(now: Date): Date {
  const la = (d: Date) => {
    const p = new Intl.DateTimeFormat("en-US", { timeZone: "America/Los_Angeles", hour12: false, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" }).formatToParts(d);
    const g = (t: string) => Number(p.find((x) => x.type === t)!.value);
    return { h: g("hour") % 24, m: g("minute") };
  };
  const { h, m } = la(now);
  const minsToMidnight = (24 * 60 - (h * 60 + m)) % (24 * 60) || 24 * 60;
  const t = new Date(now.getTime() + minsToMidnight * 60_000);
  t.setUTCSeconds(0, 0);
  return t;
}

/** The backup model while the AI saver is on (Gemini: Flash-Lite has its own daily allowance). */
export function saverModel(provider: string | undefined, env: Record<string, string | undefined>): string | undefined {
  if (env.LLM_SAVER_MODEL) return env.LLM_SAVER_MODEL;
  return provider === "gemini" ? "gemini-2.5-flash-lite" : undefined;
}

/** Reminder run: switch e-mail off after this many refusals in one run with no success. */
export const EMAIL_DOWN_AFTER = 3;
export function emailLooksDown(run: { sent: number; failed: number }): boolean {
  return run.sent === 0 && run.failed >= EMAIL_DOWN_AFTER;
}
