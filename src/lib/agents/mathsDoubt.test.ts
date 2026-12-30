import { describe, expect, it } from "vitest";
import type { LLMProvider, LLMRequest } from "@/lib/llm";
import { answerMaths, answerText, parseAnswer, parseTriage, readable, sameAnswer, sortDoubt, splitOptions, type MathsAnswer, type Triage } from "./mathsDoubt";
import { transcribeRequest } from "./photoDoubt";
import { evaluate, validName } from "./safeMath";

const V = (...exprs: string[]): MathsAnswer => ({ kind: "values", exprs });
const F = (expr: string, vars = ["x"], plusConstant = false): MathsAnswer => ({ kind: "formula", expr, vars, plusConstant });
const I = (...p: [string, string, boolean, boolean][]): MathsAnswer => ({ kind: "intervals", parts: p.map(([lo, hi, loClosed, hiClosed]) => ({ lo, hi, loClosed, hiClosed })) });
const chapters = [{ id: "mat12-ch07", name: "Integrals" }];
const problem: Triage = { subject: "maths", form: "problem", chapterId: "mat12-ch07" };

/** Replies in order; records what was asked. */
function stub(...replies: string[]): LLMProvider & { asked: LLMRequest[] } {
  const asked: LLMRequest[] = [];
  return { asked, complete: async (r) => (asked.push(r), { text: replies[asked.length - 1] ?? "", model: "stub", inputTokens: 0, outputTokens: 0 }) };
}

describe("sameAnswer", () => {
  it("compares numbers by value, in any order and form", () => {
    expect(sameAnswer(V("2*sqrt(3)/3"), V("2/sqrt(3)"))).toBe(true);
    expect(sameAnswer(V("3", "-1"), V("-1", "3"))).toBe(true);
    expect(sameAnswer(V("2", "2"), V("2"))).toBe(true); // a double root
    expect(sameAnswer(V("3"), V("3", "-1"))).toBe(false);
    expect(sameAnswer(V("0.333"), V("1/3"))).toBe(false);
  });
  it("does not round near answers together", () => {
    expect(sameAnswer(V("fact(10)"), V("3628801"))).toBe(false);
    expect(sameAnswer(V("1/2^30"), V("1/2^29"))).toBe(false);
    expect(sameAnswer(V("sin(pi)"), V("0"))).toBe(true);
  });
  it("compares formulas by substitution", () => {
    expect(sameAnswer(F("sin(2*x)"), F("2*sin(x)*cos(x)"))).toBe(true);
    expect(sameAnswer(F("sin(x)^2"), F("sin(x)"))).toBe(false);
    expect(sameAnswer(F("abs(x)"), F("x"))).toBe(false);
    expect(sameAnswer(F("a*b", ["a", "b"]), F("a+b", ["a", "b"]))).toBe(false);
  });
  it("lets antiderivatives differ by a constant, and only those", () => {
    expect(sameAnswer(F("sin(x)^2", ["x"], true), F("-cos(x)^2", ["x"], true))).toBe(true);
    expect(sameAnswer(F("sin(x)^2"), F("-cos(x)^2"))).toBe(false);
  });
  it("compares intervals with their end points", () => {
    expect(sameAnswer(I(["-inf", "2", false, true], ["3", "inf", false, false]), I(["3", "inf", false, true], ["-inf", "2", true, true]))).toBe(true);
    expect(sameAnswer(I(["1", "2", true, false]), I(["1", "2", true, true]))).toBe(false);
  });
  it("is false when something cannot be calculated or the forms differ", () => {
    expect(sameAnswer(V("foo(2)"), V("foo(2)"))).toBe(false);
    expect(sameAnswer(F("sqrt(-1-x^2)"), F("sqrt(-1-x^2)"))).toBe(false);
    expect(sameAnswer(V("2"), F("x"))).toBe(false);
  });
});

describe("splitOptions", () => {
  it("finds options typed in the same box", () => {
    expect(splitOptions("Find f(a) if f(x) = x². (A) a² (B) 2a\n(C) a (D) 0")).toEqual({
      question: "Find f(a) if f(x) = x².",
      options: [{ label: "A", text: "a²" }, { label: "B", text: "2a" }, { label: "C", text: "a" }, { label: "D", text: "0" }],
    });
    expect(splitOptions("Value of 1+1? A) 1 B) 2").options).toHaveLength(2);
  });
  it("leaves an ordinary question alone", () => {
    expect(splitOptions("If P(A) = 0.3 and P(B) = 0.4, find P(A or B)").options).toEqual([]);
    expect(splitOptions("Sets (A) and (C) are disjoint").options).toEqual([]);
  });
});

describe("parsing", () => {
  const options = [{ label: "A", text: "1" }, { label: "B", text: "2" }];
  it("accepts only a real option when the question has options", () => {
    expect(parseAnswer({ kind: "options", labels: ["b"] }, options)).toEqual({ kind: "options", labels: ["B"] });
    expect(parseAnswer({ kind: "options", labels: ["E"] }, options)).toBeNull();
    expect(parseAnswer({ kind: "values", exprs: ["2"] }, options)).toBeNull();
  });
  it("refuses letters the calculator cannot tell apart", () => {
    expect(parseAnswer({ kind: "formula", expr: "x*X", vars: ["x", "X"] }, [])).toBeNull();
    expect(parseAnswer({ kind: "none" }, [])).toBeNull();
  });
  it("sends anything unreadable to the NCERT tutor and drops unknown chapters", () => {
    expect(parseTriage("hello", chapters)).toEqual({ subject: "science", form: "problem", chapterId: null });
    expect(parseTriage('{"subject":"maths","form":"concept","chapter":"mat12-ch99"}', chapters)).toEqual({ subject: "maths", form: "concept", chapterId: null });
  });
  it("writes the answer for a student", () => {
    expect(readable("2*sqrt(3)/3")).toBe("2√(3)/3");
    expect(answerText(V("2/sqrt(3)"), []).decimal).toBe("1.1547");
    expect(answerText(V("5"), []).decimal).toBeNull();
    expect(answerText(F("x^2/2", ["x"], true), []).answer).toBe("x²/2 + C");
    expect(answerText(I(["-inf", "2", false, true]), []).answer).toBe("(−∞, 2]");
    expect(answerText({ kind: "options", labels: ["B"] }, options).answer).toBe("(B) 2");
  });
});

describe("answerMaths", () => {
  const solve = (e: string) => JSON.stringify({ steps: ["Use the formula.", "Put in the limits."], answer: { kind: "values", exprs: [e] } });
  const blind = (e: string) => JSON.stringify({ answer: { kind: "values", exprs: [e] } });
  it("shows an answer only when both solvers agree", async () => {
    const llm = stub(solve("pi/4"), blind("atan(1)"));
    expect(await answerMaths("Find ∫ from 0 to 1 of 1/(1+x²) dx", [], problem, "en", { llm, checkLlm: llm, fastLlm: llm })).toEqual({ kind: "solved", steps: ["Use the formula.", "Put in the limits."], answer: "π/4", decimal: "0.785398", chapterId: "mat12-ch07" });
    const bad = stub(solve("pi/4"), blind("pi/2"));
    expect(await answerMaths("q", [], problem, "en", { llm: bad, checkLlm: bad, fastLlm: bad })).toEqual({ kind: "unverified", chapterId: "mat12-ch07" });
  });
  it("lets a third solver decide when the first two disagree", async () => {
    const run = (a: string, b: string, c: LLMProvider) => answerMaths("q", [], problem, "en", { llm: stub(a), checkLlm: stub(b), tieLlm: c, fastLlm: stub() });
    expect(await run(solve("2"), blind("3"), stub(solve("3")))).toMatchObject({ kind: "solved", answer: "3" });
    expect((await run(solve("2"), blind("3"), stub(solve("4")))).kind).toBe("unverified");
    const down: LLMProvider = { complete: async () => { throw new Error("LLM request failed: 429"); } };
    expect((await run(solve("2"), blind("2"), down)).kind).toBe("solved");
    expect((await run(solve("2"), blind("3"), down)).kind).toBe("unverified");
    // one of the first two is busy: the other and the third are enough; with only one answer left, it stays "busy"
    const half = (tie: LLMProvider) => answerMaths("q", [], problem, "en", { llm: down, checkLlm: stub(blind("5")), tieLlm: tie, fastLlm: stub() });
    expect((await half(stub(solve("5")))).kind).toBe("solved");
    await expect(half(down)).rejects.toThrow("429");
  });
  it("never shows the second solver the first one's work", async () => {
    const llm = stub(solve("1"), blind("1"));
    await answerMaths("Find x", [], problem, "en", { llm, checkLlm: llm, fastLlm: llm });
    expect(llm.asked).toHaveLength(2);
    expect(JSON.stringify(llm.asked[1].messages)).not.toContain("Put in the limits");
  });
  it("shows an explanation only when the strict checker passes it", async () => {
    const text = "Integration by parts turns a product into an easier integral: ∫ u dv = uv − ∫ v du.";
    const concept: Triage = { ...problem, form: "concept" };
    const ok = stub(text, '{"correct": true, "answers": true, "problem": ""}');
    expect((await answerMaths("What is integration by parts?", [], concept, "en", { llm: ok, checkLlm: ok, fastLlm: ok })).kind).toBe("concept");
    const no = stub(text, '{"correct": false, "answers": true, "problem": "sign"}');
    expect((await answerMaths("What is integration by parts?", [], concept, "en", { llm: no, checkLlm: no, fastLlm: no })).kind).toBe("unverified");
    const broken = stub(text, "looks fine");
    expect((await answerMaths("What is integration by parts?", [], concept, "en", { llm: broken, checkLlm: broken, fastLlm: broken })).kind).toBe("unverified");
  });
  it("sorts with the cheaper model", async () => {
    const fastLlm = stub('{"subject":"maths","form":"problem","chapter":"mat12-ch07"}');
    expect(await sortDoubt("∫ x dx", chapters, { llm: stub(), checkLlm: stub(), fastLlm })).toEqual(problem);
  });
});

describe("shared parts stay as they were for NEET", () => {
  it("keeps the extra functions out of the science calculator", () => {
    expect(() => evaluate("atan(1)")).toThrow();
    expect(evaluate("4*atan(1)", {}, { maths: true })).toBeCloseTo(Math.PI);
    expect(evaluate("fact(5)/(fact(2)*fact(3))", {}, { maths: true })).toBe(10);
    expect(validName("sec")).toBe(true);
  });
  it("reads Mathematics photos only for JEE students", () => {
    const image = { mediaType: "image/jpeg" as const, data: "x" };
    expect(transcribeRequest(image).system).not.toContain("Mathematics");
    expect(transcribeRequest(image, { maths: true }).system).toContain("Mathematics");
  });
});
