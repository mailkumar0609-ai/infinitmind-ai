import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { freeTestModel, getLLM, type LLMProvider, type LLMToolRequest } from "@/lib/llm";
import { getSupabaseAdminServer } from "@/lib/supabaseServer";
import { flag, setFlag } from "@/lib/ops";
import { isBackground, isQuotaRefusal, nextQuotaReset, saverModel } from "@/lib/agents/healer";
import { budgetUsdFromEnv, pricesFromEnv, spendStatus, type SpendStatus } from "@/lib/llmSpend";

/**
 * Monthly LLM token budget for the automatic jobs (question writing and checks). Wraps the provider from
 * src/lib/llm.ts (rule 7: still the only place that talks to an LLM): before each call it checks this month's usage
 * (table llm_usage, migration 0018) against LLM_MONTHLY_TOKEN_BUDGET, and after each call records the tokens.
 * Over budget → the call throws BudgetExceeded, the job skips generation and the weekly digest says so.
 * The budget is in tokens and, when LLM_PRICE_IN_USD_PER_M, LLM_PRICE_OUT_USD_PER_M and LLM_MONTHLY_BUDGET_USD are set
 * (src/lib/llmSpend.ts), also in estimated dollars: whichever is reached first stops the calls.
 */
export const DEFAULT_MONTHLY_TOKENS = 3_000_000;
export const monthlyBudget = () => {
  const n = Number(process.env.LLM_MONTHLY_TOKEN_BUDGET);
  return Number.isFinite(n) && n > 0 ? n : DEFAULT_MONTHLY_TOKENS;
};

export class BudgetExceeded extends Error {
  constructor(used: number, budget: number, reason?: string) {
    super(reason ? `monthly LLM budget reached: ${reason}` : `monthly LLM budget reached (${used.toLocaleString("en-IN")} of ${budget.toLocaleString("en-IN")} tokens)`);
  }
}

/** First day of the current month in India (YYYY-MM-01). */
export function monthStartIST(now = new Date()): string {
  return new Date(now.getTime() + 5.5 * 3_600_000).toISOString().slice(0, 7) + "-01";
}

export interface MonthUsage {
  inputTokens: number;
  outputTokens: number;
  calls: number;
  byPurpose: { purpose: string; calls: number; inputTokens: number; outputTokens: number }[];
}

export async function usageThisMonth(db: SupabaseClient = getSupabaseAdminServer()): Promise<MonthUsage> {
  const { data } = await db.from("llm_usage").select("purpose, calls, input_tokens, output_tokens").gte("day", monthStartIST());
  const by = new Map<string, { purpose: string; calls: number; inputTokens: number; outputTokens: number }>();
  for (const r of data ?? []) {
    const x = by.get(r.purpose) ?? { purpose: r.purpose as string, calls: 0, inputTokens: 0, outputTokens: 0 };
    x.calls += Number(r.calls) || 0;
    x.inputTokens += Number(r.input_tokens);
    x.outputTokens += Number(r.output_tokens);
    by.set(r.purpose, x);
  }
  const byPurpose = [...by.values()].sort((a, b) => b.inputTokens + b.outputTokens - (a.inputTokens + a.outputTokens));
  return {
    inputTokens: byPurpose.reduce((n, x) => n + x.inputTokens, 0),
    outputTokens: byPurpose.reduce((n, x) => n + x.outputTokens, 0),
    calls: byPurpose.reduce((n, x) => n + x.calls, 0),
    byPurpose,
  };
}

export async function tokensThisMonth(db: SupabaseClient = getSupabaseAdminServer()): Promise<number> {
  const u = await usageThisMonth(db);
  return u.inputTokens + u.outputTokens;
}

/**
 * Night jobs (worked solutions, diagram checks) share one daily allowance of AI calls, so they never use up the AI
 * provider's daily quota (Gemini's free tier resets at 1:30 pm IST) and students' daytime AI and the morning question
 * writer always have calls left. NIGHT_AI_CALLS overrides the default.
 */
export const NIGHT_PURPOSES = ["solutions", "solutions-check", "diagram-gate", "diagram-check", "sheet", "sheet-check"];
export const DEFAULT_NIGHT_AI_CALLS = 120;
export const nightAllowance = () => {
  const n = Number(process.env.NIGHT_AI_CALLS);
  return Number.isFinite(n) && n >= 0 ? n : DEFAULT_NIGHT_AI_CALLS;
};

/** AI calls made today (India date) for the given purposes. */
export async function callsToday(db: SupabaseClient, purposes: string[], now = new Date()): Promise<number> {
  const day = new Date(now.getTime() + 5.5 * 3600_000).toISOString().slice(0, 10);
  const { data } = await db.from("llm_usage").select("calls").eq("day", day).in("purpose", purposes);
  return (data ?? []).reduce((a, r) => a + (r.calls as number), 0);
}

/** True while the night jobs may still call the AI today. */
export async function nightCallsLeft(db: SupabaseClient, now = new Date()): Promise<boolean> {
  return (await callsToday(db, NIGHT_PURPOSES, now)) < nightAllowance();
}

/** This month's spend against both budgets (tokens, and dollars when prices and a dollar budget are set). */
export async function spendNow(db: SupabaseClient = getSupabaseAdminServer()): Promise<SpendStatus & { usage: MonthUsage }> {
  const usage = await usageThisMonth(db);
  const status = spendStatus({ inputTokens: usage.inputTokens, outputTokens: usage.outputTokens, tokenBudget: monthlyBudget(), prices: pricesFromEnv(), usdBudget: budgetUsdFromEnv() });
  return { ...status, usage };
}

async function guard(db: SupabaseClient) {
  const s = await spendNow(db);
  if (s.state === "stopped") throw new BudgetExceeded(s.tokensUsed, s.tokenBudget, s.reason ?? undefined);
}

/** Background work that may run on the free test models: it sends official questions only, never a student's data (founder, 2027-01-02). */
export const FREE_BACKGROUND = ["jee-solutions", "jee-solutions-check", "neet-solutions", "neet-solutions-check", "difficulty", "note-audit", "translate", "translate-check", "lesson", "lesson-check"];

/**
 * Self-healing around every budgeted AI call (src/lib/agents/healer.ts): a quota refusal turns the AI saver on until
 * the provider's daily reset; while it is on, background work stops at once (its jobs end the run as "busy" and try
 * again later) and students' calls go to the backup model, which has its own allowance. A student call refused for
 * quota is retried once on the backup model, so the student still gets an answer.
 */
export async function healed<R extends { inputTokens: number; outputTokens: number }, Q extends { model?: string }>(purpose: string, db: SupabaseClient, req: Q, call: (req: Q) => Promise<R>): Promise<R> {
  const background = isBackground(purpose);
  if (background && freeTestModel() && !FREE_BACKGROUND.includes(purpose)) throw new Error("free test model on: background AI work is paused (quota)");
  const backup = saverModel(process.env.LLM_PROVIDER, process.env);
  const saver = await flag("ai_saver", db);
  if (saver.on && background) throw new Error(`AI saver on: today's quota is used; background work waits for the reset (quota)`);
  const first = saver.on && backup && !req.model ? { ...req, model: backup } : req;
  try {
    return await call(first);
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    // a free model's daily limit is no reason to switch the founder's own trials to saving mode
    if (!isQuotaRefusal(msg) || (background && freeTestModel())) throw e;
    await setFlag("ai_saver", `The AI provider refused for quota (${purpose}).`, { until: nextQuotaReset(new Date()) }, db).catch(() => undefined);
    if (background || !backup || first.model === backup) throw e;
    return call({ ...req, model: backup });
  }
}

export function budgetedLLM(purpose: string, db: SupabaseClient = getSupabaseAdminServer(), inner: LLMProvider = getLLM()): LLMProvider {
  return {
    async complete(req) {
      await guard(db);
      const r = await healed(purpose, db, req, (q) => inner.complete(q));
      await db.rpc("record_llm_usage", { p_purpose: purpose, p_input: r.inputTokens, p_output: r.outputTokens });
      return r;
    },
    ...(inner.completeWithTools
      ? {
          async completeWithTools(req: LLMToolRequest) {
            await guard(db);
            const r = await healed(purpose, db, req, (q) => inner.completeWithTools!(q));
            await db.rpc("record_llm_usage", { p_purpose: purpose, p_input: r.inputTokens, p_output: r.outputTokens });
            return r;
          },
        }
      : {}),
  };
}
