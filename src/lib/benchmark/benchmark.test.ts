import { describe, expect, it } from "vitest";
import type { LLMProvider } from "@/lib/llm";
import { buildPrompt, compare, parseChoice, parseItems, runBenchmark, sampleItems, scoreResults, type BenchItem } from "./benchmark";

const mk = (id: string, answer: "A" | "B" | "C" | "D" = "B", subject = "physics"): BenchItem => ({ id, subject, stem: `Q ${id}`, options: { A: "a", B: "b", C: "c", D: "d" }, answer });
const model = (fn: (prompt: string) => string): LLMProvider => ({
  complete: async (req) => ({ text: fn(req.messages[0].content as string), model: "m1", inputTokens: 50, outputTokens: 1 }),
});

describe("parseChoice", () => {
  it("reads common ways of giving one letter", () => {
    for (const [r, l] of [["B", "B"], [" c ", "C"], ["(d)", "D"], ["Answer: A", "A"], ["The correct answer is B.", "B"], ["**C**", "C"], ["a", "A"]]) expect(parseChoice(r), r).toBe(l);
  });
  it("returns null when there is no single clear letter", () => {
    for (const r of ["", "I am not sure", "Both (A) and (B) are true", "E", "Because"]) expect(parseChoice(r), r).toBeNull();
  });
});

describe("items", () => {
  it("keeps valid unique items and counts the rest", () => {
    const good = JSON.stringify(mk("1"));
    const bad = JSON.stringify({ ...mk("2"), answer: "E" });
    const noOpt = JSON.stringify({ ...mk("3"), options: { A: "x", B: "", C: "y", D: "z" } });
    const { items, skipped } = parseItems([good, good, bad, noOpt, "not json", ""].join("\n"));
    expect(items.map((i) => i.id)).toEqual(["1"]);
    expect(skipped).toBe(4);
  });
  it("sampling is deterministic and independent of input order", () => {
    const items = Array.from({ length: 30 }, (_, i) => mk(String(i)));
    const a = sampleItems(items, 10, 7).map((i) => i.id);
    expect(sampleItems([...items].reverse(), 10, 7).map((i) => i.id)).toEqual(a);
    expect(new Set(a).size).toBe(10);
    expect(sampleItems(items, 10, 8).map((i) => i.id)).not.toEqual(a);
  });
  it("the prompt shows the stem and all four options but never the key", () => {
    const p = buildPrompt(mk("1", "C"));
    expect(p).toContain("(A) a");
    expect(p).toContain("(D) d");
    expect(p).not.toMatch(/key|correct/i);
  });
});

describe("runBenchmark", () => {
  it("scores by comparing the letter with the key, per subject", async () => {
    const items = [mk("1", "B"), mk("2", "A"), mk("3", "C", "chemistry"), mk("4", "D", "chemistry")];
    const ans: Record<string, string> = { "Q 1": "B", "Q 2": "B", "Q 3": "C", "Q 4": "I don't know" };
    const rep = await runBenchmark(model((p) => ans[p.split("\n")[0]]), items);
    expect(rep).toMatchObject({ model: "m1", n: 4, correct: 2, accuracy: 0.5, unparsed: 1, errors: 0, inputTokens: 200 });
    expect(rep.bySubject.physics).toEqual({ n: 2, correct: 1, accuracy: 0.5 });
    expect(rep.bySubject.chemistry.correct).toBe(1);
  });
  it("counts a failing call as wrong, keeps going, and keeps result order", async () => {
    const llm: LLMProvider = {
      complete: async (req) => {
        if ((req.messages[0].content as string).startsWith("Q 2")) throw new Error("rate limited");
        return { text: "B", model: "m", inputTokens: 1, outputTokens: 1 };
      },
    };
    const rep = await runBenchmark(llm, [mk("1"), mk("2"), mk("3")], { concurrency: 3 });
    expect(rep.results.map((r) => r.id)).toEqual(["1", "2", "3"]);
    expect(rep).toMatchObject({ correct: 2, errors: 1, unparsed: 0 });
  });
  it("passes temperature 0 and the chosen model name", async () => {
    let seen: { temperature?: number; model?: string } = {};
    await runBenchmark({ complete: async (r) => ((seen = r), { text: "A", model: "x", inputTokens: 0, outputTokens: 0 }) }, [mk("1")], { model: "big" });
    expect(seen).toMatchObject({ temperature: 0, model: "big" });
  });
});

describe("compare", () => {
  it("counts who wins where the models differ", () => {
    const r = (ids: [string, boolean][]) => scoreResults("m", ids.map(([id, c]) => ({ id, subject: "s", chosen: "A", correct: c, inputTokens: 0, outputTokens: 0 })));
    const c = compare(r([["1", true], ["2", true], ["3", false], ["4", false]]), r([["1", true], ["2", false], ["3", true], ["4", false]]));
    expect(c).toMatchObject({ n: 4, bothRight: 1, onlyA: 1, onlyB: 1, bothWrong: 1, clearDifference: false });
  });
  it("flags a clear difference only with enough disagreements", () => {
    const mkr = (cs: boolean[]) => scoreResults("m", cs.map((c, i) => ({ id: String(i), subject: "s", chosen: "A", correct: c, inputTokens: 0, outputTokens: 0 })));
    expect(compare(mkr(Array(20).fill(true)), mkr(Array(20).fill(false))).clearDifference).toBe(true);
    expect(compare(mkr([true, true, true]), mkr([false, false, false])).clearDifference).toBe(false);
  });
});
