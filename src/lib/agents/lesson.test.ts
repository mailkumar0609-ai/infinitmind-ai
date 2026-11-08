import { describe, expect, it } from "vitest";
import type { LLMProvider, LLMRequest } from "@/lib/llm";
import { buildLesson, markCheck, numberLessonSources, parseLesson, type LessonInput } from "./lesson";

const sources = numberLessonSources(
  [
    { ref: "bio12-ch12-s12.3-p1", heading: "Energy flow", text: "Only about 10 per cent of the energy is transferred to each trophic level from the lower trophic level." },
    { ref: "bio12-ch12-s12.3-p2", heading: "Food chain", text: "Producers are autotrophs; herbivores are primary consumers." },
  ],
  [{ ref: "osbio-46-2", heading: "Ecological efficiency", text: "Trophic level transfer efficiency is usually around ten percent.", credit: "OpenStax Biology 2e. Download for free at https://openstax.org" }],
);
const q = (stem: string, answer = "B", calc: string | null = null, opts = ["1 J", "10 J", "100 J", "1000 J"]) => ({
  stem, options: { A: opts[0], B: opts[1], C: opts[2], D: opts[3] }, answer, explanation: "10% rule [1]", calc,
});
const good = {
  idea: [
    { text: "Energy passes from one trophic level to the next with only about 10% transferred [1].", cite: [1] },
    { text: "Producers are autotrophs and herbivores are primary consumers.", cite: [2] },
    { text: "Ecological efficiency beyond NCERT is also near ten percent.", cite: [3] },
  ],
  example: { problem: "Producers fix 1000 J. How much reaches herbivores?", steps: ["10% of 1000 J"], answer: "100 J", calc: "0.1*1000", value: 100, cite: [1] },
  trap: { text: "Students apply 10% to the wrong level; count each transfer once [1].", cite: [1] },
  check: [q("If producers have 100 J, herbivores get?", "B", "0.1*100"), q("Primary consumers are?", "A", null, ["herbivores", "carnivores", "producers", "decomposers"]), q("Energy transfer per level is about?", "C", "10", ["1%", "5%", "10%", "50%"])],
};

describe("parseLesson", () => {
  it("accepts a lesson that passes every code check", () => {
    const r = parseLesson(JSON.stringify(good), sources);
    expect(r.problems).toEqual([]);
    expect(r.content?.idea[0].cite).toEqual([1]);
  });
  it("requires citations and at least one NCERT citation", () => {
    const bad = { ...good, idea: good.idea.map((p) => ({ text: p.text.replace(/\[\d\]/g, ""), cite: [3] })) };
    expect(parseLesson(JSON.stringify(bad), sources).problems).toContain("no teaching point cites NCERT");
    const none = { ...good, idea: [...good.idea.slice(0, 2), { text: "A point with a citation that does not exist [9].", cite: [9] }] };
    expect(parseLesson(JSON.stringify(none), sources).problems).toContain("a teaching point has no valid citation");
  });
  it("recomputes the worked example and numerical check questions", () => {
    const wrong = { ...good, example: { ...good.example, value: 10 } };
    expect(parseLesson(JSON.stringify(wrong), sources).problems.join()).toMatch(/calc gives 100, not 10/);
    const badQ = { ...good, check: [q("If producers have 100 J, herbivores get?", "C", "0.1*100"), ...good.check.slice(1)] };
    expect(parseLesson(JSON.stringify(badQ), sources).problems.some((p) => p.startsWith("check question 1"))).toBe(true);
  });
  it("needs 3 valid check questions with 4 distinct options", () => {
    const dup = { ...good, check: [q("x?", "A", null, ["a", "a", "b", "c"]), ...good.check.slice(1)] };
    expect(parseLesson(JSON.stringify(dup), sources).problems).toContain("fewer than 3 valid check questions");
    expect(parseLesson("not json", sources).content).toBeNull();
  });
});

describe("buildLesson", () => {
  const stub = (texts: (string | ((r: LLMRequest) => string))[]): LLMProvider => {
    let i = 0;
    return { complete: async (r) => { const t = texts[Math.min(i++, texts.length - 1)]; return { text: typeof t === "function" ? t(r) : t, model: "m", inputTokens: 1, outputTokens: 1 }; } };
  };
  const examples = [1, 2, 3].map((n) => ({ year: 2020 + n, stem: `real ${n}`, options: { A: "a", B: "b", C: "c", D: "d" } }));
  const input: LessonInput = { subject: "biology", chapterName: "Ecosystem", sectionTitle: "Energy flow", sources, examples };
  const checker = (solver: string[]) =>
    stub([
      (r) => {
        const s = r.system ?? "";
        if (s.startsWith("Answer each")) return JSON.stringify({ answers: solver });
        if (s.includes("paper setter")) return JSON.stringify({ verdicts: [1, 2, 3].map(() => ({ ok: true, reason: "fine" })) });
        if (s.includes("checking a lesson")) return JSON.stringify({ results: [1, 2, 3, 4].map(() => ({ ok: true, reason: "stated" })) });
        return JSON.stringify({ results: [1, 2, 3].map(() => ({ ok: true, reason: "correct" })) });
      },
    ]);
  it("approves only when every check agrees", async () => {
    const ok = await buildLesson(input, { writer: stub([JSON.stringify(good)]), checker: checker(["B", "A", "C"]) });
    expect(ok.checks.reasons).toEqual([]);
    expect(ok.approve).toBe(true);
    const no = await buildLesson(input, { writer: stub([JSON.stringify(good)]), checker: checker(["B", "D", "C"]) });
    expect(no.approve).toBe(false);
    expect(no.checks.reasons.join()).toMatch(/check question 2: the blind solver chose D/);
  });
  it("proposes 6 check questions and keeps the first 3 that pass every check", async () => {
    const six = { ...good, check: [q("Q one?", "B", "0.1*100"), q("Q two?", "A", null, ["w", "x", "y", "z"]), q("Q three?", "C", "10", ["1%", "5%", "10%", "50%"]), q("Q four?", "D", null, ["p", "q", "r", "s"]), q("Q five?", "B", null, ["e", "f", "g", "h"]), q("Q six?", "A", null, ["i", "j", "k", "l"])] };
    const chk = stub([
      (r) => {
        const s = r.system ?? "";
        if (s.startsWith("Answer each")) return JSON.stringify({ answers: ["B", "D", "C", "D", "B", "A"] }); // question 2 wrong
        if (s.includes("paper setter")) return JSON.stringify({ verdicts: Array.from({ length: 6 }, (_, i) => ({ ok: i !== 3, reason: "level" })) }); // question 4 too easy
        if (s.includes("checking a lesson")) return JSON.stringify({ results: [1, 2, 3, 4].map(() => ({ ok: true, reason: "stated" })) });
        return JSON.stringify({ results: Array.from({ length: 6 }, () => ({ ok: true, reason: "correct" })) });
      },
    ]);
    const r = await buildLesson(input, { writer: stub([JSON.stringify(six)]), checker: chk });
    expect(r.checks.reasons).toEqual([]);
    expect(r.approve).toBe(true);
    expect(r.content?.check.map((c) => c.stem)).toEqual(["Q one?", "Q three?", "Q five?"]);
  });
  it("spends no checker calls when the code checks fail", async () => {
    let calls = 0;
    const counting: LLMProvider = { complete: async () => ((calls++), { text: "{}", model: "m", inputTokens: 0, outputTokens: 0 }) };
    const r = await buildLesson(input, { writer: stub(["{}"]), checker: counting });
    expect(r.approve).toBe(false);
    expect(calls).toBe(0);
  });
});

describe("markCheck", () => {
  it("marks by code", () => expect(markCheck([{ answer: "A" }, { answer: "B" }], ["A", null])).toEqual({ correct: 1, total: 2, right: [true, false] }));
});
