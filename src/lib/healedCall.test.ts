import { describe, expect, it, vi, beforeEach } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabaseServer", () => ({ getSupabaseAdminServer: () => null }));
const state = { saver: false, set: [] as string[] };
vi.mock("@/lib/ops", () => ({
  flag: async () => ({ on: state.saver }),
  setFlag: async (k: string) => void state.set.push(k),
}));

const QUOTA = 'LLM request failed: 429 {"message":"You exceeded your current quota"}';
const ok = (model?: string) => ({ text: "hi", inputTokens: 1, outputTokens: 1, model: model ?? "main" });
const db = {} as SupabaseClient;

describe("self-healing AI calls", () => {
  beforeEach(() => {
    state.saver = false;
    state.set = [];
    vi.stubEnv("LLM_PROVIDER", "gemini");
  });
  it("a student's call refused for quota turns the saver on and is answered by the backup model", async () => {
    const { healed } = await import("./llmBudget");
    const seen: (string | undefined)[] = [];
    const r = await healed("coordinator", db, {} as { model?: string }, async (q) => {
      seen.push(q.model);
      if (!q.model) throw new Error(QUOTA);
      return ok(q.model);
    });
    expect(seen).toEqual([undefined, "gemini-2.5-flash-lite"]);
    expect(r.model).toBe("gemini-2.5-flash-lite");
    expect(state.set).toEqual(["ai_saver"]);
  });
  it("while the saver is on: background work stops at once, students go straight to the backup model", async () => {
    const { healed } = await import("./llmBudget");
    state.saver = true;
    await expect(healed("solutions", db, {}, async () => ok())).rejects.toThrow(/quota/);
    const seen: (string | undefined)[] = [];
    await healed("tutor", db, {} as { model?: string }, async (q) => (seen.push(q.model), ok(q.model)));
    expect(seen).toEqual(["gemini-2.5-flash-lite"]);
  });
  it("other errors pass through unchanged; background quota errors are not retried", async () => {
    const { healed } = await import("./llmBudget");
    await expect(healed("tutor", db, {}, async () => { throw new Error("LLM request failed: 500 boom"); })).rejects.toThrow("500");
    let calls = 0;
    await expect(healed("generate", db, {}, async () => { calls++; throw new Error(QUOTA); })).rejects.toThrow("quota");
    expect(calls).toBe(1);
    expect(state.set).toEqual(["ai_saver"]);
  });
});
