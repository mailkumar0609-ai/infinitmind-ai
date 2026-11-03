import { describe, expect, it } from "vitest";
import type { LLMProvider, LLMRequest } from "@/lib/llm";
import { toApiMessages } from "@/lib/llm";
import { numbersFromQuestion, parseTranscription, solvePhoto, verifySolution } from "./photoDoubt";

const IMG = { mediaType: "image/jpeg" as const, data: "AAAA" };
const stub = (texts: string[]): LLMProvider & { reqs: LLMRequest[] } => {
  const reqs: LLMRequest[] = [];
  let i = 0;
  return { reqs, complete: async (r) => ((reqs.push(r), { text: texts[Math.min(i++, texts.length - 1)], model: "m", inputTokens: 1, outputTokens: 1 })) };
};
const tr = (o: object) => JSON.stringify({ readable: true, science: true, kind: "numerical", question: "A body of mass 2 kg moves at 3 m/s. Find its kinetic energy.", options: [{ label: "A", text: "9 J" }, { label: "B", text: "18 J" }], ...o });
const tutor = { llm: stub(["x"]), retrieve: async () => [] };

describe("toApiMessages", () => {
  it("puts images before the text", () => {
    const m = toApiMessages([{ role: "user", content: "hi", images: [IMG] }, { role: "assistant", content: "ok" }]);
    expect(m[0].content).toEqual([{ type: "image", source: { type: "base64", media_type: "image/jpeg", data: "AAAA" } }, { type: "text", text: "hi" }]);
    expect(m[1].content).toBe("ok");
  });
});

describe("parseTranscription", () => {
  it("cleans options and defaults to theory", () => {
    const t = parseTranscription(`Here: ${tr({ kind: "x", options: [{ label: "a", text: "1" }, { label: "Z", text: "no" }] })}`)!;
    expect(t.kind).toBe("theory");
    expect(t.options).toEqual([{ label: "A", text: "1" }]);
    expect(parseTranscription("no json")).toBeNull();
  });
});

describe("verifySolution", () => {
  const t = parseTranscription(tr({}))!;
  const sol = (o: object) => JSON.stringify({ steps: ["KE = 1/2 m v^2"], expression: "0.5 * 2 * 3^2", answer: 9, unit: "J", ...o });
  it("accepts a solution the code can reproduce and picks the option", () => {
    expect(verifySolution(sol({}), t)).toMatchObject({ kind: "numerical", answer: 9, matchedOption: "A" });
  });
  it("refuses when the model's number disagrees with its own expression", () => {
    expect(verifySolution(sol({ answer: 18 }), t)).toEqual({ kind: "unverified", question: t.question, reason: "mismatch" });
  });
  it("refuses bad expressions and bad shapes", () => {
    expect(verifySolution(sol({ expression: "process.exit()" }), t).kind).toBe("unverified");
    expect(verifySolution(sol({ steps: [] }), t).kind).toBe("unverified");
    expect(verifySolution("nope", t).kind).toBe("unverified");
  });
  it("leaves the option empty when none matches", () => {
    expect(verifySolution(sol({ expression: "0.5*2*4^2", answer: 16 }), t)).toMatchObject({ kind: "numerical", matchedOption: null });
  });
});

describe("solvePhoto", () => {
  it("sends the picture once, then solves a numerical question", async () => {
    const llm = stub([tr({}), JSON.stringify({ steps: ["KE = 1/2 m v^2"], expression: "0.5*2*9", answer: 9, unit: "J" })]);
    const r = await solvePhoto(IMG, "en", { llm, tutor });
    expect(r).toMatchObject({ kind: "numerical", matchedOption: "A" });
    expect(llm.reqs[0].messages[0].images).toHaveLength(1);
    expect(llm.reqs[1].messages[0].images).toBeUndefined();
  });
  it("stops on unreadable and off-topic pictures", async () => {
    expect((await solvePhoto(IMG, "en", { llm: stub([tr({ readable: false })]), tutor })).kind).toBe("unreadable");
    expect((await solvePhoto(IMG, "en", { llm: stub([tr({ science: false })]), tutor })).kind).toBe("off_topic");
  });
  it("sends a theory question to the grounded tutor", async () => {
    const llm = stub([tr({ kind: "theory", question: "Why do stomata close at noon?", options: [] })]);
    const r = await solvePhoto(IMG, "en", { llm, tutor: { llm: stub(["stomata noon", "x"]), retrieve: async () => [] } });
    expect(r).toMatchObject({ kind: "theory", result: { outcome: { kind: "not_found" } } });
  });
  it("answers from the bank without a solver call when the question is already there", async () => {
    const llm = stub([tr({})]);
    const bank = [{ id: "q9", stem: "A body of mass 2 kg moves at 3 m/s. Find its kinetic energy.", answer: "A", options: [{ label: "A", text: "9 J" }] }];
    const r = await solvePhoto(IMG, "en", { llm, tutor, findCandidates: async () => bank });
    expect(r).toMatchObject({ kind: "bank", match: { id: "q9", answer: "A", answerText: "9 J" } });
    expect(llm.reqs).toHaveLength(1); // only the reading call
  });
});

describe("numbersFromQuestion", () => {
  it("accepts numbers from the question, constants, powers of ten and small factors", () => {
    expect(numbersFromQuestion("0.5*2*3^2", "mass 2 kg, speed 3 m/s")).toBe(true);
    expect(numbersFromQuestion("6/(1+(2*3)/(2+3))", "Figure: 2 Ω and 3 Ω in parallel, in series with 1 Ω, across a 6 V battery")).toBe(true);
    expect(numbersFromQuestion("3e8/1.5", "speed of light 3 × 10^8 m/s, refractive index 1.5")).toBe(true);
    expect(numbersFromQuestion("2*9.8*5", "dropped from 5 m")).toBe(true);
    expect(numbersFromQuestion("5/1000", "5 g")).toBe(true);
  });
  it("refuses numbers the question never gave (an assumed figure)", () => {
    expect(numbersFromQuestion("12/(2.5+1.5)", "The current passing through the battery in the given circuit is:")).toBe(false);
  });
  it("makes verifySolution refuse an invented value", () => {
    const t = parseTranscription(JSON.stringify({ readable: true, science: true, kind: "numerical", question: "The current through the battery in the given circuit is:", options: [{ label: "A", text: "1.5 A" }] }))!;
    expect(verifySolution(JSON.stringify({ steps: ["Assume the standard circuit"], expression: "6/4", answer: 1.5, unit: "A" }), t).kind).toBe("unverified");
  });
});

describe("solvePhoto retry", () => {
  const q = tr({ question: "Figure: 6 Ω in series with 1.5 Ω across a 15 V battery. Find the current.", options: [{ label: "A", text: "2 A" }] });
  it("asks once more when the expression used a worked-out number, and accepts the rewrite", async () => {
    const llm = stub([q, JSON.stringify({ steps: ["R = 7.5"], expression: "15/7.5", answer: 2, unit: "A" }), JSON.stringify({ steps: ["R = 6 + 1.5"], expression: "15/(6+1.5)", answer: 2, unit: "A" })]);
    const r = await solvePhoto(IMG, "en", { llm, tutor });
    expect(r).toMatchObject({ kind: "numerical", answer: 2, matchedOption: "A" });
    expect(llm.reqs).toHaveLength(3);
    expect(llm.reqs[2].messages.at(-1)!.content).toContain("7.5");
  });
  it("gives up after one retry", async () => {
    const bad = JSON.stringify({ steps: ["R = 7.5"], expression: "15/7.5", answer: 2, unit: "A" });
    const llm = stub([q, bad, bad]);
    expect((await solvePhoto(IMG, "en", { llm, tutor })).kind).toBe("unverified");
    expect(llm.reqs).toHaveLength(3);
  });
});

