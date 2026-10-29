import { describe, expect, it } from "vitest";
import type { LLMProvider } from "@/lib/llm";
import { checkLevel, evaluate, isNumerical, numericProblem, optionNumber, parseLevel, strictDecision } from "./strictGate";

const opts = (a: string, b: string, c: string, d: string) => ({ A: a, B: b, C: c, D: d });

describe("safe calculator", () => {
  it("evaluates arithmetic, powers, functions and constants", () => {
    expect(evaluate("2 + 3 * 4")).toBe(14);
    expect(evaluate("(2 + 3) * 4")).toBe(20);
    expect(evaluate("2^3^2")).toBe(512);
    expect(evaluate("-2^2")).toBe(-4);
    expect(evaluate("6.63e-34 * 3e8 / 500e-9")).toBeCloseTo(3.978e-19, 22);
    expect(evaluate("sqrt(16) + sin(30)")).toBeCloseTo(4.5, 10);
    expect(evaluate("2 × pi ÷ 2")).toBeCloseTo(Math.PI, 10);
    expect(evaluate("log(1000) + ln(e)")).toBeCloseTo(4, 10);
  });
  it("refuses anything that is not arithmetic", () => {
    for (const bad of ["process.exit()", "alert(1)", "2 +", "1/0", "constructor", "x * 2", ""]) expect(() => evaluate(bad)).toThrow();
  });
});

describe("numerical check", () => {
  it("reads numbers from options", () => {
    expect(optionNumber("4.2 × 10⁻³ J")).toBeCloseTo(0.0042, 10);
    expect(optionNumber("2.5e3 m")).toBe(2500);
    expect(optionNumber("−3/4 m s⁻¹")).toBe(-0.75);
    expect(optionNumber("1,200 N")).toBe(1200);
    expect(optionNumber("zero")).toBeNull();
  });
  it("needs a calc for numerical questions and a matching key", () => {
    const o = opts("2 m/s", "4 m/s", "8 m/s", "16 m/s");
    expect(isNumerical(o)).toBe(true);
    expect(numericProblem({ options: o, answer: "B" })).toMatch(/without a calculation/);
    expect(numericProblem({ options: o, answer: "B", calc: "sqrt(2*8*1)" })).toBeNull();
    expect(numericProblem({ options: o, answer: "C", calc: "sqrt(2*8*1)" })).toMatch(/recomputed 4/);
    expect(numericProblem({ options: opts("4.0 J", "4.01 J", "8 J", "2 J"), answer: "A", calc: "2*2" })).toMatch(/also matches/);
  });
  it("ignores non-numerical questions", () => {
    expect(numericProblem({ options: opts("Mitochondria", "Ribosome", "Golgi", "Nucleus"), answer: "A" })).toBeNull();
  });
});

describe("NEET-level comparison", () => {
  const real = [1, 2, 3].map((i) => ({ year: 2020 + i, stem: `Real ${i}`, options: opts("a", "b", "c", "d") }));
  const draft = { stem: "Draft", options: opts("a", "b", "c", "d"), answer: "A" as const };
  it("parses verdicts and gives none without 3 real examples", async () => {
    expect(parseLevel('x {"verdicts":[{"ok":false,"reason":"too easy"}]} y', 1)).toEqual([{ ok: false, reason: "too easy" }]);
    expect(parseLevel("garbage", 2)).toEqual([null, null]);
    const llm: LLMProvider = { complete: async () => ({ text: '{"verdicts":[{"ok":true,"reason":"fine"}]}', model: "m", inputTokens: 1, outputTokens: 1 }) };
    expect((await checkLevel([draft], real, llm)).verdicts).toEqual([{ ok: true, reason: "fine" }]);
    expect((await checkLevel([draft], real.slice(0, 2), llm)).verdicts).toEqual([null]);
  });
  it("approves only when every strict check passes", () => {
    const ok = { ok: true, reason: "" };
    expect(strictDecision({ base: { reasons: [] }, numeric: null, level: ok, ncertLinked: true }).approve).toBe(true);
    expect(strictDecision({ base: { reasons: [] }, numeric: "x", level: ok, ncertLinked: true }).approve).toBe(false);
    expect(strictDecision({ base: { reasons: [] }, numeric: null, level: null, ncertLinked: true }).approve).toBe(false);
    expect(strictDecision({ base: { reasons: [] }, numeric: null, level: { ok: false, reason: "easy" }, ncertLinked: true }).reasons).toEqual(["below NEET level: easy"]);
    expect(strictDecision({ base: { reasons: ["solver disagreed"] }, numeric: null, level: ok, ncertLinked: false }).reasons.length).toBe(2);
  });
});
