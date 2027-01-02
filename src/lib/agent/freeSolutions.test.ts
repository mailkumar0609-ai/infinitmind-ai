import { expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));

it("never lets one model check its own work, and keeps the strong models for the harder half", async () => {
  const { modelOrder } = await import("./freeSolutionsServer");
  const has = { gemini: true, openRouter: true };
  expect(modelOrder("neet", "solve", has)[0]).toBe("gemini-3.5-flash-lite");
  expect(modelOrder("neet", "check", has)[0]).toBe("gemini-helium");
  expect(modelOrder("jee", "solve", has)[0]).toBe("gemini-helium");
  expect(modelOrder("jee", "check", has)[0]).toBe("gemini-3.5-flash-lite");
  for (const e of ["neet", "jee"] as const) for (const m of modelOrder(e, "solve", has)) expect(modelOrder(e, "check", has, m)).not.toContain(m);
  expect(modelOrder("neet", "solve", has)[1]).toBe("particle-ai/particle-1:free");
  expect(modelOrder("neet", "check", { gemini: false, openRouter: false })).toEqual([]);
});
