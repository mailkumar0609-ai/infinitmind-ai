import { describe, expect, it } from "vitest";
import { cardRuleProblem, checkCards, healthProblem, questionDecision, verifyQuestions } from "./qualityGate";
import type { LLMProvider } from "@/lib/llm";

const fake = (text: string): LLMProvider => ({ complete: async () => ({ text, model: "fake", inputTokens: 1, outputTokens: 1 }) });

describe("questionDecision", () => {
  const ok = { ok: true, reason: "fine" };
  it("approves only when every check passes", () => {
    expect(questionDecision({ answer: "B", warnings: [], solverAnswer: "B", verdict: ok }).approve).toBe(true);
    expect(questionDecision({ answer: "B", warnings: [], solverAnswer: "C", verdict: ok }).reasons[0]).toContain("chose C");
    expect(questionDecision({ answer: "B", warnings: [], solverAnswer: null, verdict: ok }).approve).toBe(false);
    expect(questionDecision({ answer: "B", warnings: ["x"], solverAnswer: "B", verdict: ok }).approve).toBe(false);
    expect(questionDecision({ answer: "B", warnings: [], solverAnswer: "B", verdict: null }).approve).toBe(false);
    expect(questionDecision({ answer: "B", warnings: [], solverAnswer: "B", verdict: { ok: false, reason: "two right" } }).reasons).toEqual([
      "checker: two right",
    ]);
  });
});

describe("LLM checks", () => {
  it("reads verdicts and treats a bad reply as no verdict", async () => {
    const q = { stem: "Site of aerobic respiration?", options: { A: "a", B: "b", C: "c", D: "d" }, answer: "A" as const, explanation: "e" };
    const good = await verifyQuestions("p", [q, q], fake('{"results":[{"ok":true,"reason":"r"},{"ok":false,"reason":"no"}]}'));
    expect(good.verdicts).toEqual([
      { ok: true, reason: "r" },
      { ok: false, reason: "no" },
    ]);
    const bad = await checkCards([{ prompt: "x _____", answer: "y" }], fake("sorry"));
    expect(bad.verdicts).toEqual([null]);
  });
});

describe("cardRuleProblem", () => {
  it("catches structural problems", () => {
    expect(cardRuleProblem("_____ are the sites of protein synthesis.", "Ribosomes")).toBeNull();
    expect(cardRuleProblem("Thus, _____ is a hyperglycemic hormone.", "glucagon")).toBeNull(); // context left to the checker
    expect(cardRuleProblem("Each limb is made of _____ bones.", "30")).toBeNull();
    expect(cardRuleProblem("Reprint 2026-27 TABLE 2.1 Characteristics of the Five Kingdoms _____ Protista", "Monera")).toContain("heading");
    expect(cardRuleProblem("Golgi apparatus is the site. 8.5.3.3 _____ These are vesicles.", "Lysosomes")).toContain("heading");
    expect(cardRuleProblem("Fever could be confirmed by HUMAN HEALTH AND DISEASE Widal _____", "test")).toContain("heading");
    expect(cardRuleProblem("No blank here.", "x")).toBe("no blank");
  });
});

describe("healthProblem", () => {
  it("withdraws likely wrong keys and negative discrimination, but only with enough answers", () => {
    expect(healthProblem({ n: 40, pCorrect: 0.25, topWrongShare: 0.75, discrimination: -0.5 })).toContain("key may be wrong");
    expect(healthProblem({ n: 40, pCorrect: 0.5, topWrongShare: 0.3, discrimination: -0.2 })).toContain("higher scores");
    expect(healthProblem({ n: 40, pCorrect: 0.5, topWrongShare: 0.5, discrimination: 0.5 })).toBeNull();
    expect(healthProblem({ n: 10, pCorrect: 0, topWrongShare: 1, discrimination: -1 })).toBeNull();
  });
});
