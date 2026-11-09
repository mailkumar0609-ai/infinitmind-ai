import { describe, expect, it } from "vitest";
import type { LLMProvider } from "@/lib/llm";
import { calculationBody, isCalculation, lowYield, partitionFailures, solveCalculation, TRANSIENT, type PastQuestion } from "./solutions";
import { explainRequest } from "./explainer";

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
    expect(calculationBody(q, ["Initial velocity: u = 10 = 10", "Time: t = 2.5e-3 = 2.5e-3"])).toBe("1. Initial velocity: u = 10\n2. Time: t = 2.5e-3\nAnswer: (B) 20 m/s");
  });
});

describe("busy AI service is not the question's fault", () => {
  it("rate limits and outages stop the run instead of marking the question failed", () => {
    for (const m of ["LLM request failed: 429 {", "503 Service Unavailable", "rate limit exceeded", "Request timed out", "fetch failed"]) expect(TRANSIENT.test(m)).toBe(true);
    for (const m of ["code got (C), official key is (B)", "NCERT passages do not support the key", "not verified (no_option)"]) expect(TRANSIENT.test(m)).toBe(false);
  });
});

describe("retrying held-back questions under newer checks", () => {
  it("old failures get one more try; current-version failures and key disagreements stay blocked", () => {
    const { blocked, retry } = partitionFailures(
      [
        { q: "a", why: "NCERT passages do not support the key" },
        { q: "b", why: "not verified (no_value)" },
        { q: "c", why: "code got (C), official key is (B)" },
        { q: "d", why: "NCERT passages do not support the key", v: 2 },
        { q: "e", why: "second check did not agree" },
        { q: "e", why: "second check did not agree", v: 2 },
      ],
      2,
    );
    expect([...retry].sort()).toEqual(["a", "b"]);
    expect([...blocked].sort()).toEqual(["c", "d", "e"]);
  });
});

describe("explanations may use OpenStax only as a credited extra", () => {
  const q = { stem: "x", options: { A: "a", B: "b", C: "c", D: "d" }, answer: "A" };
  const ncert = { n: 1, chunkId: "c1", chapterId: "ch", heading: null, text: "NCERT text" };
  it("the 'prefer NCERT' rule is added only when a Beyond NCERT passage is given", () => {
    expect(explainRequest(q, [ncert], "en").system).not.toContain("OpenStax");
    const r = explainRequest(q, [ncert, { ...ncert, n: 2, chunkId: "d1", credit: "OpenStax Chemistry 2e. Download for free at https://openstax.org", url: "https://openstax.org" }], "en");
    expect(r.system).toContain("Prefer NCERT");
    expect(r.messages[0].content).toContain("[2] Beyond NCERT");
  });
});

describe("low-yield guard", () => {
  it("stops only after enough attempts and fewer than 1 in 4 passing", () => {
    expect(lowYield(7, 0)).toBe(false);
    expect(lowYield(8, 1)).toBe(true);
    expect(lowYield(8, 2)).toBe(false);
    expect(lowYield(20, 4)).toBe(true);
    expect(lowYield(20, 5)).toBe(false);
  });
});
