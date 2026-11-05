import { describe, expect, it } from "vitest";
import { budgetUsdFromEnv, estimateUsd, pricesFromEnv, spendStatus } from "./llmSpend";

const prices = { inUsdPerM: 3, outUsdPerM: 15 };

describe("llmSpend", () => {
  it("estimates dollars from tokens", () => {
    expect(estimateUsd(1_000_000, 0, prices)).toBeCloseTo(3);
    expect(estimateUsd(0, 1_000_000, prices)).toBeCloseTo(15);
    expect(estimateUsd(2_000_000, 100_000, prices)).toBeCloseTo(7.5);
  });

  it("reads prices only when both are set and valid", () => {
    expect(pricesFromEnv({ LLM_PRICE_IN_USD_PER_M: "3", LLM_PRICE_OUT_USD_PER_M: "15" })).toEqual(prices);
    expect(pricesFromEnv({ LLM_PRICE_IN_USD_PER_M: "3" })).toBeNull();
    expect(pricesFromEnv({ LLM_PRICE_IN_USD_PER_M: "x", LLM_PRICE_OUT_USD_PER_M: "15" })).toBeNull();
    expect(pricesFromEnv({ LLM_PRICE_IN_USD_PER_M: "", LLM_PRICE_OUT_USD_PER_M: "" })).toBeNull();
  });

  it("dollar budget must be above zero", () => {
    expect(budgetUsdFromEnv({ LLM_MONTHLY_BUDGET_USD: "20" })).toBe(20);
    expect(budgetUsdFromEnv({ LLM_MONTHLY_BUDGET_USD: "0" })).toBeNull();
    expect(budgetUsdFromEnv({})).toBeNull();
  });

  it("stays ok, warns from 80%, stops at 100% of the token budget", () => {
    const base = { outputTokens: 0, tokenBudget: 1000, prices: null, usdBudget: null };
    expect(spendStatus({ ...base, inputTokens: 500 }).state).toBe("ok");
    expect(spendStatus({ ...base, inputTokens: 800 }).state).toBe("warn");
    const s = spendStatus({ ...base, inputTokens: 1000 });
    expect(s.state).toBe("stopped");
    expect(s.reason).toMatch(/token budget/);
    expect(s.usdEstimate).toBeNull();
  });

  it("stops on the dollar budget even when tokens are far below their limit", () => {
    const s = spendStatus({ inputTokens: 1_000_000, outputTokens: 1_000_000, tokenBudget: 50_000_000, prices, usdBudget: 10 });
    expect(s.usdEstimate).toBeCloseTo(18);
    expect(s.state).toBe("stopped");
    expect(s.reason).toMatch(/dollar budget/);
  });

  it("a dollar budget without prices cannot stop anything", () => {
    const s = spendStatus({ inputTokens: 900_000, outputTokens: 0, tokenBudget: 3_000_000, prices: null, usdBudget: 1 });
    expect(s.state).toBe("ok");
    expect(s.usdPct).toBeNull();
  });

  it("when both limits are passed the token reason is reported", () => {
    const s = spendStatus({ inputTokens: 2_000_000, outputTokens: 0, tokenBudget: 1_000_000, prices, usdBudget: 1 });
    expect(s.state).toBe("stopped");
    expect(s.reason).toMatch(/token budget/);
  });

  it("warns from 80% of the dollar budget while tokens are low", () => {
    const s = spendStatus({ inputTokens: 0, outputTokens: 1_000_000, tokenBudget: 50_000_000, prices, usdBudget: 18 });
    expect(s.usdPct).toBeCloseTo(83.33, 1);
    expect(s.state).toBe("warn");
  });

  it("a zero token budget shows 0% instead of dividing by zero", () => {
    const s = spendStatus({ inputTokens: 5, outputTokens: 5, tokenBudget: 0, prices: null, usdBudget: null });
    expect(s.tokenPct).toBe(0);
    expect(Number.isFinite(s.pct)).toBe(true);
  });
});
