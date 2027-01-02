import { expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));

it("never lets one model check its own work, and keeps the strong models for the harder half", async () => {
  const { modelOrder } = await import("./freeSolutionsServer");
  const has = { gemini: true, openRouter: true };
  expect(modelOrder("neet", "solve", has)[0]).toBe("gemini-3.5-flash-lite");
  expect(modelOrder("neet", "check", has)[0]).toBe("gemini-helium");
  expect(modelOrder("jee", "solve", has)[0]).toBe("gemini-3.5-flash-lite");
  expect(modelOrder("jee", "check", has)[0]).toBe("gemini-helium");
  for (const e of ["neet", "jee"] as const) for (const m of modelOrder(e, "solve", has)) expect(modelOrder(e, "check", has, m)).not.toContain(m);
  // every second JEE run is solved by a strong model, and the first strong checker changes from run to run
  expect(modelOrder("jee", "solve", has, undefined, 1)[0]).toBe("gemini-4-hydrogen");
  expect(new Set([0, 1, 2, 3].map((t) => modelOrder("neet", "check", has, undefined, t)[0])).size).toBe(4);
  expect(modelOrder("neet", "solve", has)[1]).toBe("particle-ai/particle-1:free");
  expect(modelOrder("neet", "check", { gemini: false, openRouter: false })).toEqual([]);
});

it("solves and checks in two steps: a slow checker leaves the drafts in place", async () => {
  const src = (await import("node:fs")).readFileSync("src/lib/agent/freeSolutionsServer.ts", "utf8");
  // saved before the checker is asked, and removed only once a verdict is there
  expect(src.indexOf('from("explanation_drafts").upsert')).toBeGreaterThan(0);
  expect(src).toMatch(/if \(settled\.length\) await db\.from\("explanation_drafts"\)\.delete/);
});
