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

describe("structures in a photo", () => {
  it("adds code-computed facts for valid SMILES and drops invalid ones", () => {
    const t = parseTranscription(tr({ question: "How many sigma bonds are in the molecule?", structures: ["CC(=O)O", "C(C)(C)(C)(C)C"] }))!;
    expect(t.question).toContain("Structure read as SMILES CC(=O)O: formula C2H4O2; 7 sigma and 1 pi bonds");
    expect(t.question).not.toContain("C(C)(C)(C)(C)C");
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
  it("refuses an answer that matches none of the number options, and says why for the retry", () => {
    const r = verifySolution(sol({ expression: "0.5*2*4^2", answer: 16 }), t);
    expect(r).toMatchObject({ kind: "unverified", reason: "no_option" });
    expect(r.problem).toContain("matches none of the options");
  });
  it("leaves the option empty when the question has no options", () => {
    const t2 = parseTranscription(tr({ options: [] }))!;
    expect(verifySolution(sol({}), t2)).toMatchObject({ kind: "numerical", matchedOption: null });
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
    expect(numbersFromQuestion("(4 + sqrt(4^2 + 4*5))/2", "speed 20 m/s, height 25 m, g = 10 m/s²")).toBe(true); // 5 = 10/2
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
  const q = tr({ question: "Figure: 6 Ω in series with 1.3 Ω across a 15 V battery. Find the current.", options: [{ label: "A", text: "2.05 A" }] });
  it("asks once more when the expression used a worked-out number, and accepts the rewrite", async () => {
    const llm = stub([q, JSON.stringify({ steps: ["R = 7.3"], expression: "15/7.3", answer: 2.0548, unit: "A" }), JSON.stringify({ steps: ["R = 6 + 1.3"], expression: "15/(6+1.3)", answer: 2.0548, unit: "A" })]);
    const r = await solvePhoto(IMG, "en", { llm, tutor });
    expect(r).toMatchObject({ kind: "numerical", matchedOption: "A" });
    expect(llm.reqs).toHaveLength(3);
    expect(llm.reqs[2].messages.at(-1)!.content).toContain("7.3");
  });
  it("gives up after one retry", async () => {
    const bad = JSON.stringify({ steps: ["R = 7.3"], expression: "15/7.3", answer: 2.0548, unit: "A" });
    const llm = stub([q, bad, bad]);
    expect((await solvePhoto(IMG, "en", { llm, tutor })).kind).toBe("unverified");
    expect(llm.reqs).toHaveLength(3);
  });
});

describe("step and circuit solutions", () => {
  const circuitQ = parseTranscription(
    tr({ question: "Figure: 12 V cell, + at P, − at N; 2 Ω between P and X; 6 Ω between X and N; 3 Ω between X and N. Find the current through the cell.", options: [{ label: "A", text: "1.5 A" }, { label: "B", text: "3 A" }] }),
  )!;
  it("evaluates named steps in code and shows each value", () => {
    const r = verifySolution(
      JSON.stringify({ method: "steps", work: [{ text: "parallel", name: "Rp", expr: "6*3/(6+3)" }, { text: "series", name: "R", expr: "Rp+2" }, { text: "Ohm's law", name: "I", expr: "12/R" }], unit: "A" }),
      circuitQ,
    );
    expect(r).toMatchObject({ kind: "numerical", answer: 3, unit: "A", matchedOption: "B" });
    expect((r as { steps: string[] }).steps[0]).toBe("parallel: Rp = 6*3/(6+3) = 2");
  });
  it("solves a listed circuit by nodal analysis", () => {
    const r = verifySolution(
      JSON.stringify({
        method: "circuit",
        parts: [
          { id: "E", type: "V", a: "P", b: "N", value: 12 },
          { id: "R1", type: "R", a: "P", b: "X", value: 2 },
          { id: "R2", type: "R", a: "X", b: "N", value: 6 },
          { id: "R3", type: "R", a: "X", b: "N", value: 3 },
        ],
        ask: { kind: "current", id: "E" },
        explain: ["6 Ω and 3 Ω are in parallel, then in series with 2 Ω."],
      }),
      circuitQ,
    );
    expect(r).toMatchObject({ kind: "numerical", unit: "A", matchedOption: "B" });
    expect((r as { answer: number }).answer).toBeCloseTo(3, 9);
  });
  it("refuses a circuit with a value not in the question", () => {
    const r = verifySolution(
      JSON.stringify({ method: "circuit", parts: [{ id: "E", type: "V", a: "P", b: "N", value: 12 }, { id: "R1", type: "R", a: "P", b: "N", value: 7 }], ask: { kind: "current", id: "E" } }),
      circuitQ,
    );
    expect(r).toMatchObject({ kind: "unverified", reason: "unknown_numbers" });
  });
  it("retries once with the code's finding, then answers", async () => {
    const wrong = JSON.stringify({ method: "steps", work: [{ text: "", name: "I", expr: "12/6" }], unit: "A" }); // 2 A: no option
    const right = JSON.stringify({ method: "steps", work: [{ text: "", name: "Rp", expr: "6*3/(6+3)" }, { text: "", name: "I", expr: "12/(Rp+2)" }], unit: "A" });
    const llm = stub([JSON.stringify({ readable: true, science: true, kind: "numerical", question: circuitQ.question, options: circuitQ.options }), wrong, right]);
    const r = await solvePhoto(IMG, "en", { llm, tutor });
    expect(r).toMatchObject({ kind: "numerical", matchedOption: "B" });
    expect(llm.reqs[2].messages.at(-1)!.content).toContain("matches none of the options");
  });
});


describe("symbol options (F/2, 3F/8)", () => {
  const q = "Two identical charged conducting spheres A and B have their centres separated by a certain distance. The charge on each sphere is q, and the force of repulsion between them is F. A third identical uncharged sphere touches A, then B, and is removed. The new force between A and B is:";
  const opts = [
    { label: "A", text: "\\frac{F}{2}" },
    { label: "B", text: "\\frac{F}{3}" },
    { label: "C", text: "\\frac{3F}{8}" },
    { label: "D", text: "\\frac{F}{4}" },
  ];
  const reply = JSON.stringify({ method: "steps", unit: "F", work: [
    { text: "A after contact", name: "qA", expr: "1/2" },
    { text: "B after contact", name: "qB", expr: "(1/2 + 1)/2" },
    { text: "new force / F", name: "ratio", expr: "qA*qB" },
  ] });

  it("reads LaTeX options as plain text and picks 3F/8", () => {
    const t = parseTranscription(JSON.stringify({ readable: true, science: true, kind: "numerical", question: q, options: opts }))!;
    expect(t.options[2].text).toBe("3F/8");
    expect(verifySolution(reply, t)).toMatchObject({ kind: "numerical", matchedOption: "C" });
  });

  it("solves it even when the reader called it theory", async () => {
    const llm = stub([JSON.stringify({ readable: true, science: true, kind: "theory", question: q, options: opts }), reply]);
    expect(await solvePhoto(IMG, "en", { llm, tutor })).toMatchObject({ kind: "numerical", matchedOption: "C" });
  });
});

describe("formula options (string goes slack at angle theta)", () => {
  const q = "Q5. A bob of heavy mass is suspended by a light string of length l. The bob is given a horizontal velocity v0. If the string gets slack at some point, making an angle θ from the horizontal, the ratio of the speed of the bob at that point to its initial speed is";
  const opts = [
    { label: "A", text: "(sin(theta) / (2 + 3 sin(theta)))^1/2" },
    { label: "B", text: "(sin(theta))^1/2" },
    { label: "C", text: "(1 / (2 + 3 sin(theta)))^1/2" },
    { label: "D", text: "(cos(theta) / (2 + 3 sin(theta)))^1/2" },
  ];
  const good = JSON.stringify({ method: "steps", unit: "", work: [
    { text: "slack: tension 0", name: "v2", expr: "g*l*sin(theta)" },
    { text: "energy", name: "u2", expr: "v2 + 2*g*l*(1 + sin(theta))" },
    { text: "ratio", name: "ratio", expr: "sqrt(v2/u2)" },
  ] });
  const wrong = JSON.stringify({ method: "steps", work: [{ text: "", name: "ratio", expr: "sqrt(g*sin(theta))" }] });

  it("checks the formula by substitution and picks A", async () => {
    const llm = stub([JSON.stringify({ readable: true, science: true, kind: "numerical", question: q, options: opts }), good]);
    expect(await solvePhoto(IMG, "en", { llm, tutor })).toMatchObject({ kind: "numerical", matchedOption: "A", formula: opts[0].text });
    expect(llm.reqs[1].messages[0].content).toContain("formulas in theta");
  });

  it("retries a wrong formula once, then hides it", async () => {
    const llm = stub([JSON.stringify({ readable: true, science: true, kind: "numerical", question: q, options: opts }), wrong, wrong]);
    expect(await solvePhoto(IMG, "en", { llm, tutor })).toMatchObject({ kind: "unverified", reason: "no_option" });
    expect(llm.reqs[2].messages.at(-1)!.content).toContain("does not equal any option");
  });
});

describe("formula options with two symbols (kq²/r², G M m / r²)", () => {
  const q = "Q9. Two point charges q and 2q are placed a distance r apart in air. In terms of k, q and r, the magnitude of the force between them is";
  const opts = [
    { label: "A", text: "kq²/r²" },
    { label: "B", text: "kq/r" },
    { label: "C", text: "2kq²/r²" },
    { label: "D", text: "kq²/r" },
  ];
  const read = JSON.stringify({ readable: true, science: true, kind: "numerical", question: q, options: opts });
  const good = JSON.stringify({ method: "steps", unit: "", work: [{ text: "Coulomb: F = k q (2q) / r^2", name: "F", expr: "k*q*(2*q)/r^2" }] });
  const slip = JSON.stringify({ method: "steps", unit: "", work: [{ text: "F = k q q / r^2", name: "F", expr: "k*q*q/r^2" }] });

  it("picks C by substitution", async () => {
    const llm = stub([read, good]);
    expect(await solvePhoto(IMG, "en", { llm, tutor })).toMatchObject({ kind: "numerical", matchedOption: "C", formula: "2kq²/r²" });
    expect(llm.reqs[1].messages[0].content).toMatch(/formulas in (k, q, r|q, k, r|r, k, q)/);
  });

  it("a slip (forgot the 2) picks the wrong-looking option only if it truly equals the working", async () => {
    const llm = stub([read, slip]);
    // k q² / r² is option A, and it equals the slipped working at every sample, so A is what the working says
    expect(await solvePhoto(IMG, "en", { llm, tutor })).toMatchObject({ kind: "numerical", matchedOption: "A" });
  });

  it("an ambiguous option (kq²/2r) is never verified", async () => {
    const amb = JSON.stringify({ readable: true, science: true, kind: "numerical", question: q, options: [{ label: "A", text: "kq²/2r" }, { label: "B", text: "kq/r" }, { label: "C", text: "2kq²/r²" }, { label: "D", text: "kq²/r" }] });
    const llm = stub([amb, good, good]);
    const r = await solvePhoto(IMG, "en", { llm, tutor });
    expect(r.kind).not.toBe("numerical");
  });
});

describe("all NEET option styles reach a checked answer", () => {
  const solve = async (question: string, options: { label: string; text: string }[], reply: object, kind = "numerical") => {
    const llm = stub([JSON.stringify({ readable: true, science: true, kind, question, options }), JSON.stringify(reply)]);
    return solvePhoto(IMG, "en", { llm, tutor });
  };
  const opts = (...t: string[]) => t.map((text, i) => ({ label: "ABCD"[i], text }));

  it("roots: speed 2√2 m/s", async () => {
    const r = await solve("A body falls from rest through 0.4 m (g = 10 m/s^2). Find its speed.", opts("2 m/s", "2√2 m/s", "4 m/s", "√2 m/s"), { method: "steps", unit: "m/s", work: [{ text: "v = sqrt(2gh)", name: "v", expr: "sqrt(2*10*0.4)" }] });
    expect(r).toMatchObject({ kind: "numerical", matchedOption: "B" });
  });

  it("π: time period π/5 s", async () => {
    const r = await solve("A spring of constant 100 N/m holds a 1 kg mass. Find the time period.", opts("π/5 s", "π/10 s", "2π s", "π s"), { method: "steps", unit: "s", work: [{ text: "T = 2π sqrt(m/k)", name: "T", expr: "2*pi*sqrt(1/100)" }] });
    expect(r).toMatchObject({ kind: "numerical", matchedOption: "A" });
  });

  it("half-life constant 0.693 is allowed", async () => {
    const r = await solve("A first-order reaction has k = 0.0693 per min. Find its half-life.", opts("10 min", "100 min", "1 min", "6.93 min"), { method: "steps", unit: "min", work: [{ text: "t1/2 = 0.693/k", name: "t", expr: "0.693/0.0693" }] });
    expect(r).toMatchObject({ kind: "numerical", matchedOption: "A" });
  });

  it("2-part ratio 1:4", async () => {
    const r = await solve("Two wires of the same material have radii 2 mm and 1 mm and equal length. Ratio of their resistances?", opts("1:2", "1:4", "4:1", "2:1"), { method: "steps", unit: "", work: [{ text: "R ∝ 1/r^2", name: "ratio", expr: "1^2/2^2" }] });
    expect(r).toMatchObject({ kind: "numerical", matchedOption: "B" });
  });

  it("genetics: dihybrid F2 ratio 9:3:3:1, even when read as theory", async () => {
    const r = await solve("In a dihybrid cross RrYy x RrYy, the phenotypic ratio of the F2 offspring is", opts("1:2:1", "9:3:3:1", "3:1", "1:1:1:1"), {
      method: "steps", ratio: ["yr", "gr", "yw", "gw"], work: [
        { text: "both dominant", name: "yr", expr: "3*3" }, { text: "round green", name: "gr", expr: "3*1" },
        { text: "wrinkled yellow", name: "yw", expr: "1*3" }, { text: "both recessive", name: "gw", expr: "1*1" }],
    }, "theory");
    expect(r).toMatchObject({ kind: "numerical", matchedOption: "B" });
  });

  it("the retry tells the model how the options were read", async () => {
    const llm = stub([JSON.stringify({ readable: true, science: true, kind: "numerical", question: "A 2 kg body moves at 3 m/s. Find its kinetic energy.", options: opts("4.5 mJ", "18 mJ") }), JSON.stringify({ method: "steps", unit: "J", work: [{ text: "", name: "ke", expr: "0.5*2*3^2" }] })]);
    await solvePhoto(IMG, "en", { llm, tutor });
    expect(llm.reqs[2].messages.at(-1)!.content).toContain("read as A = 4.5, B = 18");
  });
});

describe("percent options", () => {
  it("a probability of 0.25 matches 25%", async () => {
    const options = [{ label: "A", text: "50%" }, { label: "B", text: "25%" }, { label: "C", text: "75%" }, { label: "D", text: "100%" }];
    const llm = stub([JSON.stringify({ readable: true, science: true, kind: "numerical", question: "Two carriers Aa x Aa have a child. Probability that the child is aa?", options }), JSON.stringify({ method: "steps", work: [{ text: "1/2 x 1/2", name: "p", expr: "(1/2)*(1/2)" }] })]);
    expect(await solvePhoto(IMG, "en", { llm, tutor })).toMatchObject({ kind: "numerical", matchedOption: "B" });
  });
});
