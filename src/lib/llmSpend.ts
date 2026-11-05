/**
 * Money view of the monthly AI budget (pure functions, no database, no secrets). Tokens stay the source of truth
 * (table llm_usage); dollars are an ESTIMATE from two blended prices you set in the environment:
 *   LLM_PRICE_IN_USD_PER_M / LLM_PRICE_OUT_USD_PER_M   price per million input / output tokens of your main model
 *   LLM_MONTHLY_BUDGET_USD                             optional stop in dollars (calls stop when the estimate reaches it)
 * With no prices set, the dollar meter is hidden and only the token budget applies, exactly as before.
 */
export interface Prices {
  inUsdPerM: number;
  outUsdPerM: number;
}

const num = (v: string | undefined): number | null => {
  const n = Number(v);
  return v !== undefined && v.trim() !== "" && Number.isFinite(n) && n >= 0 ? n : null;
};

/** Prices from the environment, or null when either is missing. */
export function pricesFromEnv(env: Record<string, string | undefined> = process.env): Prices | null {
  const i = num(env.LLM_PRICE_IN_USD_PER_M);
  const o = num(env.LLM_PRICE_OUT_USD_PER_M);
  return i === null || o === null ? null : { inUsdPerM: i, outUsdPerM: o };
}

/** The dollar stop, or null when not set (or not above zero). */
export function budgetUsdFromEnv(env: Record<string, string | undefined> = process.env): number | null {
  const n = num(env.LLM_MONTHLY_BUDGET_USD);
  return n !== null && n > 0 ? n : null;
}

export function estimateUsd(inputTokens: number, outputTokens: number, p: Prices): number {
  return (inputTokens * p.inUsdPerM + outputTokens * p.outUsdPerM) / 1_000_000;
}

export type SpendState = "ok" | "warn" | "stopped";

export interface SpendStatus {
  tokensUsed: number;
  tokenBudget: number;
  tokenPct: number;
  /** null when no prices are set */
  usdEstimate: number | null;
  /** null when no dollar budget is set */
  usdBudget: number | null;
  usdPct: number | null;
  /** the larger of the two percentages */
  pct: number;
  state: SpendState;
  /** why calls are stopped, when they are */
  reason: string | null;
}

export const WARN_AT_PCT = 80;

/** One verdict from tokens and (when prices exist) dollars: stopped at 100% of either, warn from 80%. */
export function spendStatus(args: {
  inputTokens: number;
  outputTokens: number;
  tokenBudget: number;
  prices: Prices | null;
  usdBudget: number | null;
}): SpendStatus {
  const tokensUsed = args.inputTokens + args.outputTokens;
  const tokenPct = args.tokenBudget > 0 ? (100 * tokensUsed) / args.tokenBudget : 0;
  const usdEstimate = args.prices ? estimateUsd(args.inputTokens, args.outputTokens, args.prices) : null;
  const usdPct = usdEstimate !== null && args.usdBudget ? (100 * usdEstimate) / args.usdBudget : null;
  const pct = Math.max(tokenPct, usdPct ?? 0);
  let reason: string | null = null;
  if (tokenPct >= 100) reason = `token budget reached (${tokensUsed.toLocaleString("en-IN")} of ${args.tokenBudget.toLocaleString("en-IN")})`;
  else if (usdPct !== null && usdPct >= 100) reason = `dollar budget reached (about $${usdEstimate!.toFixed(2)} of $${args.usdBudget!.toFixed(2)})`;
  return { tokensUsed, tokenBudget: args.tokenBudget, tokenPct, usdEstimate, usdBudget: args.usdBudget, usdPct, pct, state: reason ? "stopped" : pct >= WARN_AT_PCT ? "warn" : "ok", reason };
}
