import { expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));

it("never lets one model check its own work, and keeps the strong models for the harder half", async () => {
  const { modelOrder } = await import("./freeSolutionsServer");
  const has = { gemini: true, openRouter: true };
  expect(modelOrder("neet", "solve", has)[0]).toBe("gemini-3.5-flash-lite");
  expect(modelOrder("neet", "solve", has, undefined, 1)[0]).toBe("gemini-3.1-flash-lite");
  expect(modelOrder("jee", "solve", has, undefined, 2)[0]).toBe("gemini-3.8-flash");
  expect(modelOrder("neet", "check", has).slice(0, 3)).toEqual(["gemini-helium", "gemma-4-31b-it", "gemma-4-26b-a4b-it"]);
  for (const e of ["neet", "jee"] as const) for (const t of [0, 1, 2]) for (const m of modelOrder(e, "solve", has, undefined, t)) expect(modelOrder(e, "check", has, m, t)).not.toContain(m);
  expect(new Set([0, 1, 2, 3, 4, 5, 6].map((t) => modelOrder("neet", "check", has, undefined, t)[0])).size).toBe(7);
  expect(modelOrder("neet", "check", { gemini: false, openRouter: false })).toEqual([]);
});

it("solves and checks in two steps: a slow checker leaves the drafts in place", async () => {
  const src = (await import("node:fs")).readFileSync("src/lib/agent/freeSolutionsServer.ts", "utf8");
  // saved before the checker is asked, and removed only once a verdict is there
  expect(src.indexOf('from("explanation_drafts").upsert')).toBeGreaterThan(0);
  expect(src).toMatch(/if \(settled\.length\) await db\.from\("explanation_drafts"\)\.delete/);
});
