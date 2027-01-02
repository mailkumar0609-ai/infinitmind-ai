import { describe, expect, it, vi } from "vitest";
import type { LLMProvider } from "@/lib/llm";
import { bodyOf, readItems, solveBatch, tidyMath, type BatchItem } from "./batchSolver";

const say = (reply: unknown): LLMProvider & { complete: ReturnType<typeof vi.fn> } => ({ complete: vi.fn(async () => ({ text: typeof reply === "string" ? reply : JSON.stringify(reply), model: "t", inputTokens: 1, outputTokens: 1 })) });
const K = (answer: string) => ({ answer, numeric: null, multi: null });
const items: BatchItem[] = ["A", "B", "C", "D"].map((a, i) => ({ id: `q${i + 1}`, text: `stem ${i + 1}`, key: K(a) }));
const good = (n: number, answer: string) => ({ n, steps: ["1. $F=ma$", "so it is right"], answer });

describe("readItems", () => {
  it("reads a list, a wrapped list and a reply that was cut off", () => {
    expect(readItems('[{"n":1,"steps":["a } b"]},{"n":2}]')).toEqual([{ n: 1, steps: ["a } b"] }, { n: 2 }]);
    expect(readItems('[{"right":"$\\sqrt{x}$"}]')).toEqual([{ right: "$\\sqrt{x}$" }]); // LaTeX with single backslashes
    expect(readItems('```json\n[{"n":1}]\n```')).toEqual([{ n: 1 }]);
    expect(readItems('[{"n":1,"x":"\\\\ce{H2O}"},{"n":2,"steps":["cut')).toEqual([{ n: 1, x: "\\ce{H2O}" }]);
  });
});

describe("solveBatch", () => {
  it("keeps only answers that equal the official key and pass the second model; the solver never sees the keys", async () => {
    const solver = say([good(1, "A"), good(2, "C"), good(3, "(C)"), good(4, "D")]);
    const checker = say([{ n: 1, ok: true }, { n: 2, ok: false, problem: "step 1 is wrong" }]); // q1 and q3; nothing said about q4
    const r = await solveBatch(items, { solver, checker });
    expect(r.get("q1")).toEqual({ ok: true, body: "1. $F=ma$\n2. so it is right\nAnswer: (A)" });
    expect(r.get("q2")).toMatchObject({ ok: false, why: expect.stringContaining("not the official key B") });
    expect(r.get("q3")).toMatchObject({ ok: false, why: "checker: step 1 is wrong" });
    expect(r.get("q4")).toMatchObject({ ok: false, why: "checker: no clear answer" });
    expect(JSON.stringify(solver.complete.mock.calls[0][0])).not.toMatch(/official|"key"/);
    expect(checker.complete.mock.calls[0][0].messages[0].content).not.toContain("stem 2");
  });
  it("numbers the pictures in the order they are attached", async () => {
    const image = { mediaType: "image/webp" as const, data: "AA" };
    const solver = say([]);
    await solveBatch([items[0], { ...items[1], image }, { ...items[2], image }], { solver, checker: say([]) });
    const m = solver.complete.mock.calls[0][0].messages[0];
    expect(m.content).toContain("Question 2 (picture 1)");
    expect(m.content).toContain("Question 3 (picture 2)");
    expect(m.images).toHaveLength(2);
  });
  it("does not call the checker when nothing matches", async () => {
    const checker = say([]);
    await solveBatch(items, { solver: say("busy"), checker });
    expect(checker.complete).not.toHaveBeenCalled();
  });
});

it("writes numbers, several letters and refuses formulas that cannot be drawn", () => {
  expect(bodyOf({ steps: ["x"], answer: 5 }, { answer: null, numeric: "5", multi: null })).toMatchObject({ ok: true, body: "1. x\nAnswer: 5" });
  expect(bodyOf({ steps: ["x"], answer: "A, C" }, { answer: null, numeric: null, multi: "A,C" })).toMatchObject({ ok: true, body: "1. x\nAnswer: (A,C)" });
  expect(bodyOf({ steps: ["$\\frac$"], answer: "A" }, K("A")).ok).toBe(false);
  expect(bodyOf({ steps: [], answer: "A" }, K("A")).ok).toBe(false);
});

it("puts words below a letter in braces, and leaves everything else alone", () => {
  expect(tidyMath("P_out $P_out=V_s^2/R$, $n_1$, $x_{max}$, $E_a$")).toBe("P_out $P_{\\text{out}}=V_s^2/R$, $n_1$, $x_{max}$, $E_a$");
});
