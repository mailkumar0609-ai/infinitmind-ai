import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabaseServer", () => ({ getSupabaseAdminServer: vi.fn() }));
vi.mock("@/lib/email", () => ({ sendEmail: vi.fn() }));

const { stepErrors, dailyJobProblem } = await import("./runs");
const { budgetedLLM, monthStartIST, BudgetExceeded } = await import("@/lib/llmBudget");

describe("stepErrors", () => {
  it("finds errors reported by steps, at any depth", () => {
    expect(stepErrors({ health: { checked: 3 }, cards: { error: "stats unavailable" }, generation: { calls: 0 } })).toEqual(["cards: stats unavailable"]);
    expect(stepErrors({ a: { b: { error: "x" } } })).toEqual(["a.b: x"]);
    expect(stepErrors({ ok: true })).toEqual([]);
    expect(stepErrors(null)).toEqual([]);
  });
});

describe("LLM budget", () => {
  it("uses the Indian calendar month", () => {
    expect(monthStartIST(new Date("2026-10-31T20:00:00Z"))).toBe("2026-11-01"); // already 1 Nov in India
    expect(monthStartIST(new Date("2026-10-15T00:00:00Z"))).toBe("2026-10-01");
  });

  const fakeDb = (used: number) => {
    const rpc = vi.fn(async () => ({ error: null }));
    const db = {
      from: () => ({ select: () => ({ gte: async () => ({ data: [{ input_tokens: used, output_tokens: 0 }] }) }) }),
      rpc,
    };
    return { db, rpc };
  };
  const inner = { complete: vi.fn(async () => ({ text: "ok", model: "m", inputTokens: 100, outputTokens: 20 })) };

  it("records usage under the budget", async () => {
    const { db, rpc } = fakeDb(10);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const r = await budgetedLLM("generate", db as any, inner).complete({ messages: [] });
    expect(r.text).toBe("ok");
    expect(rpc).toHaveBeenCalledWith("record_llm_usage", { p_purpose: "generate", p_input: 100, p_output: 20 });
  });

  it("refuses once the month's budget is used", async () => {
    const { db } = fakeDb(10_000_000);
    inner.complete.mockClear();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    await expect(budgetedLLM("generate", db as any, inner).complete({ messages: [] })).rejects.toBeInstanceOf(BudgetExceeded);
    expect(inner.complete).not.toHaveBeenCalled();
  });
});

describe("LLM dollar budget", () => {
  it("stops calls when the estimated cost reaches the dollar budget, even below the token budget", async () => {
    const db = { from: () => ({ select: () => ({ gte: async () => ({ data: [{ purpose: "photo", calls: 4, input_tokens: 1_000_000, output_tokens: 1_000_000 }] }) }) }), rpc: vi.fn() };
    const inner = { complete: vi.fn(async () => ({ text: "ok", model: "m", inputTokens: 1, outputTokens: 1 })) };
    const old = { ...process.env };
    process.env.LLM_PRICE_IN_USD_PER_M = "3";
    process.env.LLM_PRICE_OUT_USD_PER_M = "15";
    process.env.LLM_MONTHLY_BUDGET_USD = "10";
    process.env.LLM_MONTHLY_TOKEN_BUDGET = "50000000";
    try {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      await expect(budgetedLLM("photo", db as any, inner).complete({ messages: [] })).rejects.toThrow(/dollar budget/);
      expect(inner.complete).not.toHaveBeenCalled();
    } finally {
      process.env = old;
    }
  });
});

describe("dailyJobProblem", () => {
  const now = new Date("2026-10-30T12:00:00Z");
  it("does not call a new deployment failing", () => {
    expect(dailyJobProblem(1, "2026-10-30T00:30:00Z", now)).toBeNull(); // first day
    expect(dailyJobProblem(1, "2026-10-28T00:30:00Z", now)).toBeNull(); // 3 days, 2 may be missed
  });
  it("flags missed days once it has been running a week", () => {
    expect(dailyJobProblem(5, "2026-10-01T00:30:00Z", now)).toBeNull();
    expect(dailyJobProblem(4, "2026-10-01T00:30:00Z", now)).toContain("4 of the last 7 days");
    expect(dailyJobProblem(0, undefined, now)).toContain("never run");
  });
});
