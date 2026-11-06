import { describe, expect, it } from "vitest";
import type { LLMProvider } from "@/lib/llm";
import { calculationBody, isCalculation, solveCalculation, type PastQuestion } from "./solutions";

const fake = (...replies: string[]): LLMProvider & { calls: number } => {
  const llm = {
    calls: 0,
    async complete() {
      const text = replies[Math.min(llm.calls, replies.length - 1)];
      llm.calls++;
      return { text, inputTokens: 1, outputTokens: 1, model: "fake" };
    },
  };
  return llm as unknown as LLMProvider & { calls: number };
};

// A real NEET-style numerical: v = u + at with u = 10 m/s, a = 2 m/s², t = 5 s → 20 m/s
const q: PastQuestion = {
  stem: "A body starts with a velocity of 10 m/s and accelerates uniformly at 2 m/s² for 5 s. Its final velocity is",
  options: [
    { label: "A", text: "15 m/s" },
    { label: "B", text: "20 m/s" },
    { label: "C", text: "25 m/s" },
    { label: "D", text: "30 m/s" },
  ],
  key: "B",
};
const steps = (expr: string) => JSON.stringify({ method: "steps", work: [{ text: "v = u + at", name: "v", expr }], unit: "m/s" });

describe("isCalculation", () => {
  it("number options are a calculation; word options are not", () => {
    expect(isCalculation(q)).toBe(true);
    expect(isCalculation({ ...q, options: ["Mitochondria", "Ribosome", "Golgi body", "Lysosome"].map((text, i) => ({ label: "ABCD"[i], text })) })).toBe(false);
  });
});

describe("solveCalculation: kept only when the code's answer is the official key", () => {
  it("steps calculated by code and matching the key → kept, with the value worked out by code", async () => {
    const r = await solveCalculation(q, fake(steps("10 + 2*5")));
    expect(r).toMatchObject({ ok: true });
    if (r.ok) expect(r.steps[0]).toContain("= 20");
  });
  it("a working that lands on another option is never saved, even if the model is confident", async () => {
    const r = await solveCalculation(q, fake(steps("10 + 3*5")));
    expect(r).toEqual({ ok: false, why: "code got (C), official key is (B)" });
  });
  it("invented numbers are refused; one retry with the code's finding can fix it", async () => {
    const llm = fake(steps("10 + 2*7"), steps("10 + 2*5"));
    const r = await solveCalculation(q, llm);
    expect(llm.calls).toBe(2);
    expect(r.ok).toBe(true);
  });
  it("if the retry still fails, nothing is shown", async () => {
    const r = await solveCalculation(q, fake("not json", "still not json"));
    expect(r.ok).toBe(false);
  });
});

describe("calculationBody", () => {
  it("numbered steps then the answer with its option text", () => {
    expect(calculationBody(q, ["v = u + at: v = 10 + 2*5 = 20"])).toBe("1. v = u + at: v = 10 + 2*5 = 20\nAnswer: (B) 20 m/s");
  });
});
