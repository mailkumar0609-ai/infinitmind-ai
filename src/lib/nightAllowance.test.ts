import { afterEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { callsToday, nightAllowance, nightCallsLeft, NIGHT_PURPOSES } from "./llmBudget";
import { maskEmails } from "./agent/notifications";

vi.mock("server-only", () => ({}));

const db = (rows: { calls: number }[], seen: { day?: string; purposes?: string[] } = {}) =>
  ({
    from: () => ({
      select: () => ({
        eq: (_: string, day: string) => {
          seen.day = day;
          return { in: async (_c: string, p: string[]) => ((seen.purposes = p), { data: rows }) };
        },
      }),
    }),
  }) as unknown as SupabaseClient;

afterEach(() => vi.unstubAllEnvs());

describe("night AI allowance: the night jobs never use up the day's AI quota", () => {
  it("counts today's calls (India date) for the night purposes only", async () => {
    const seen: { day?: string; purposes?: string[] } = {};
    expect(await callsToday(db([{ calls: 50 }, { calls: 30 }], seen), NIGHT_PURPOSES, new Date("2026-11-06T19:00:00Z"))).toBe(80);
    expect(seen.day).toBe("2026-11-07"); // 00:30 IST
    expect(seen.purposes).toEqual(["solutions", "solutions-check", "diagram-gate", "diagram-check", "sheet", "sheet-check"]);
  });
  it("stops at the allowance (120 by default, NIGHT_AI_CALLS overrides)", async () => {
    expect(nightAllowance()).toBe(120);
    expect(await nightCallsLeft(db([{ calls: 119 }]))).toBe(true);
    expect(await nightCallsLeft(db([{ calls: 120 }]))).toBe(false);
    vi.stubEnv("NIGHT_AI_CALLS", "200");
    expect(await nightCallsLeft(db([{ calls: 150 }]))).toBe(true);
  });
});

describe("email errors are logged without addresses", () => {
  it("keeps the server's reason, hides addresses", () => {
    expect(maskEmails("Invalid login: 535 Username and Password not accepted for ab.c+1@gmail.com")).toBe("Invalid login: 535 Username and Password not accepted for ***@***");
  });
});
