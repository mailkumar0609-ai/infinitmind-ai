import { describe, expect, it, vi } from "vitest";
import type { LLMProvider } from "@/lib/llm";
import { drawable, matchesKey, solveJee, type OfficialKey } from "./jeeSolver";

const K = (k: Partial<OfficialKey>): OfficialKey => ({ answer: null, numeric: null, multi: null, ...k });
const say = (...replies: unknown[]): LLMProvider & { complete: ReturnType<typeof vi.fn> } => ({ complete: vi.fn(async () => ({ text: JSON.stringify(replies.shift()), model: "t", inputTokens: 1, outputTokens: 1 })) });
const image = { mediaType: "image/webp" as const, data: "AA" };
const chapters = [{ id: "mat11-ch10", name: "Conic Sections" }];
const good = { chapter: "mat11-ch10", steps: ["1. $a=4$.", "So $x=\\frac14$."], answer: "C" };

it("accepts only what the official key accepts", () => {
  expect(matchesKey("(B)", K({ answer: "B" }))).toBe(true);
  expect(matchesKey("A", K({ answer: "B" }))).toBe(false);
  expect(matchesKey("C, A", K({ multi: "A,C|A" }))).toBe(true);
  expect(matchesKey("A,C,D", K({ multi: "A,C" }))).toBe(false);
  expect(matchesKey("0.153", K({ numeric: "0.14..0.16" }))).toBe(true);
  expect(matchesKey("0.2", K({ numeric: "0.14..0.16" }))).toBe(false);
  expect(matchesKey("", K({ numeric: "5" }))).toBe(false);
});
it("knows which formulas can be drawn", () => expect([drawable("x $\\frac12$"), drawable("x $\\frac1$$"), drawable("$\\nosuch{1}$"), drawable("a $ b")]).toEqual([true, false, false, false]));

describe("solveJee", () => {
  const run = (key: OfficialKey, s: unknown, c: unknown) => {
    const [solver, checker] = [say(s), say(c)];
    return solveJee({ image, key, chapters }, { solver, checker }).then((r) => ({ r, solver, checker }));
  };
  it("keeps a solution that reaches the key and passes the checker, and never shows the key to the solver", async () => {
    const { r, solver } = await run(K({ answer: "C" }), good, { ok: true, chapterFits: true, problem: "" });
    expect(r).toEqual({ ok: true, body: "1. $a=4$.\n2. So $x=\\frac14$.\nAnswer: (C)", chapterId: "mat11-ch10" });
    expect(JSON.stringify(solver.complete.mock.calls[0][0].messages)).not.toMatch(/key|\(C\)/);
  });
  it("drops a different answer without asking the checker", async () => {
    const { r, checker } = await run(K({ answer: "A" }), good, { ok: true });
    expect(r.ok).toBe(false);
    expect(checker.complete).not.toHaveBeenCalled();
  });
  it("drops a right answer with a wrong step, and broken output", async () => {
    expect((await run(K({ answer: "C" }), good, { ok: false, problem: "step 1" })).r.ok).toBe(false);
    expect((await run(K({ answer: "C" }), { ...good, steps: ["$\\frac$", "x"] }, { ok: true })).r.ok).toBe(false);
    expect((await run(K({ answer: "C" }), "nothing", { ok: true })).r.ok).toBe(false);
    expect((await run(K({}), good, { ok: true })).r.ok).toBe(false);
  });
});

it("reads the free requests left today", async () => {
  const { parseFreeLeft } = await import("@/lib/llm");
  expect(parseFreeLeft({ data: { free_model_daily_requests: { limit: 50, used: 12, remaining: 38 } } })).toBe(38);
  expect(parseFreeLeft({ data: { free_model_daily_requests: { limit: 50, used: 60 } } })).toBe(0);
  expect([parseFreeLeft({ data: {} }), parseFreeLeft(null)]).toEqual([null, null]);
});
