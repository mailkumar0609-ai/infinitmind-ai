import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/course/server", () => ({ chapterWeight: () => 1 }));
vi.mock("@/lib/supabaseServer", () => ({ getSupabaseAdminServer: () => ({}) }));

describe("thinness: thin chapters are filled first", async () => {
  const { thinness, LIVE_PER_WEIGHT } = await import("./content");
  it("0 when the chapter has enough live questions for how often NEET asks it", () => {
    expect(thinness(200, 100)).toBe(0);
    expect(thinness(150, 100)).toBe(0);
  });
  it("larger the thinner it is (Mechanical Properties of Solids: 13 live for a weight of 40)", () => {
    expect(LIVE_PER_WEIGHT).toBe(1.5);
    expect(thinness(13, 40)).toBeGreaterThan(thinness(50, 40));
    expect(thinness(0, 40)).toBe(10);
  });
});
