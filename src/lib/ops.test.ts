import { describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabaseServer", () => ({ getSupabaseAdminServer: () => null }));

const fakeDb = (row: { value?: object; reason?: string; set_at?: string; until?: string | null } | null) => {
  const calls = { reads: 0 };
  const db = {
    from: () => ({
      select: () => ({ eq: () => ({ maybeSingle: async () => (calls.reads++, { data: row }) }) }),
    }),
  } as unknown as SupabaseClient;
  return { db, calls };
};

describe("ops flags", () => {
  it("a switch past its 'until' is off; reads are cached 30 s unless a fresh read is asked for", async () => {
    vi.resetModules();
    const { flag } = await import("./ops");
    const t = Date.parse("2026-11-07T07:50:00Z");
    const on = fakeDb({ value: {}, reason: "quota", set_at: "2026-11-07T07:47:00Z", until: "2026-11-07T08:00:00Z" });
    expect((await flag("ai_saver", on.db, t)).on).toBe(true);
    await flag("ai_saver", on.db, t + 10_000);
    expect(on.calls.reads).toBe(1);
    await flag("ai_saver", on.db, t + 10_000, true);
    expect(on.calls.reads).toBe(2);
    const later = fakeDb({ until: "2026-11-07T08:00:00Z" });
    expect((await flag("email_down", later.db, Date.parse("2026-11-07T08:01:00Z"))).on).toBe(false);
  });
  it("a database error never blocks the app (counts as off)", async () => {
    vi.resetModules();
    const { flag } = await import("./ops");
    const broken = { from: () => { throw new Error("no table"); } } as unknown as SupabaseClient;
    expect((await flag("email_down", broken)).on).toBe(false);
  });
});
