import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { getLLM, type LLMProvider, type LLMToolRequest } from "@/lib/llm";
import { getSupabaseAdminServer } from "@/lib/supabaseServer";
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

export function budgetedLLM(purpose: string, db: SupabaseClient = getSupabaseAdminServer(), inner: LLMProvider = getLLM()): LLMProvider {
  return {
    async complete(req) {
      await guard(db);
      const r = await inner.complete(req);
      await db.rpc("record_llm_usage", { p_purpose: purpose, p_input: r.inputTokens, p_output: r.outputTokens });
      return r;
    },
    ...(inner.completeWithTools
      ? {
          async completeWithTools(req: LLMToolRequest) {
            await guard(db);
            const r = await inner.completeWithTools!(req);
            await db.rpc("record_llm_usage", { p_purpose: purpose, p_input: r.inputTokens, p_output: r.outputTokens });
            return r;
          },
        }
      : {}),
  };
}
