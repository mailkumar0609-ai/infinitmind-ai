import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { getLLM, type LLMProvider, type LLMToolRequest } from "@/lib/llm";
import { getSupabaseAdminServer } from "@/lib/supabaseServer";

/**
 * Monthly LLM token budget for the automatic jobs (question writing and checks). Wraps the provider from
 * src/lib/llm.ts (rule 7: still the only place that talks to an LLM): before each call it checks this month's usage
 * (table llm_usage, migration 0018) against LLM_MONTHLY_TOKEN_BUDGET, and after each call records the tokens.
 * Over budget → the call throws BudgetExceeded, the job skips generation and the weekly digest says so.
 */
export const DEFAULT_MONTHLY_TOKENS = 3_000_000;
export const monthlyBudget = () => {
  const n = Number(process.env.LLM_MONTHLY_TOKEN_BUDGET);
  return Number.isFinite(n) && n > 0 ? n : DEFAULT_MONTHLY_TOKENS;
};

export class BudgetExceeded extends Error {
  constructor(used: number, budget: number) {
    super(`monthly LLM budget reached (${used.toLocaleString("en-IN")} of ${budget.toLocaleString("en-IN")} tokens)`);
  }
}

/** First day of the current month in India (YYYY-MM-01). */
export function monthStartIST(now = new Date()): string {
  return new Date(now.getTime() + 5.5 * 3_600_000).toISOString().slice(0, 7) + "-01";
}

export async function tokensThisMonth(db: SupabaseClient = getSupabaseAdminServer()): Promise<number> {
  const { data } = await db.from("llm_usage").select("input_tokens, output_tokens").gte("day", monthStartIST());
  return (data ?? []).reduce((a, r) => a + Number(r.input_tokens) + Number(r.output_tokens), 0);
}

export function budgetedLLM(purpose: string, db: SupabaseClient = getSupabaseAdminServer(), inner: LLMProvider = getLLM()): LLMProvider {
  return {
    async complete(req) {
      const used = await tokensThisMonth(db);
      const budget = monthlyBudget();
      if (used >= budget) throw new BudgetExceeded(used, budget);
      const r = await inner.complete(req);
      await db.rpc("record_llm_usage", { p_purpose: purpose, p_input: r.inputTokens, p_output: r.outputTokens });
      return r;
    },
    ...(inner.completeWithTools
      ? {
          async completeWithTools(req: LLMToolRequest) {
            const used = await tokensThisMonth(db);
            const budget = monthlyBudget();
            if (used >= budget) throw new BudgetExceeded(used, budget);
            const r = await inner.completeWithTools!(req);
            await db.rpc("record_llm_usage", { p_purpose: purpose, p_input: r.inputTokens, p_output: r.outputTokens });
            return r;
          },
        }
      : {}),
  };
}
