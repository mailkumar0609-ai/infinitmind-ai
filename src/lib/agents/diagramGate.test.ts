import { describe, expect, it } from "vitest";
import type { LLMProvider } from "@/lib/llm";
import { gateDiagram, labelExplanation, type DiagramQ } from "./diagramGate";

const fake = (...replies: string[]) => {
  let i = 0;
  return { async complete() { return { text: replies[Math.min(i++, replies.length - 1)], inputTokens: 1, outputTokens: 1, model: "f" }; } } as unknown as LLMProvider;
};
const q: DiagramQ = {
  stem: "Identify the parts labelled A, B, C and D in the given figure (Structure of mitochondrion).",
  options: { A: "A – Matrix, B – Cristae, C – Outer membrane, D – Inner membrane", B: "x", C: "y", D: "z" },
  key: "A",
  caption: "Structure of mitochondrion",
  image: { mediaType: "image/webp", data: "AAAA" },
};
const ok = JSON.stringify({ letters_clear: true, one_part_each: true, answer_given_away: false, key_correct: true, neet_level: true, problem: "" });

describe("gateDiagram: live only when a blind solve and a strict image check both pass", () => {
  it("passes", async () => {
    expect(await gateDiagram(q, [], fake('{"answer":"A"}'), fake(ok))).toEqual({ pass: true });
  });
  it("blind solver disagreeing with NCERT's labels keeps it a draft (the key is never changed)", async () => {
    expect(await gateDiagram(q, [], fake('{"answer":"C"}'), fake(ok))).toEqual({ pass: false, why: "blind solver chose (C), key is (A)" });
  });
  it("any failed check (answer visible, ambiguous letter, easy, unparseable) keeps it a draft", async () => {
    for (const bad of [{ answer_given_away: true }, { one_part_each: false }, { neet_level: false }, { letters_clear: "yes" }]) {
      const r = await gateDiagram(q, [], fake('{"answer":"A"}'), fake(JSON.stringify({ ...JSON.parse(ok), ...bad })));
      expect(r.pass).toBe(false);
    }
    expect((await gateDiagram(q, [], fake('{"answer":"A"}'), fake("no"))).pass).toBe(false);
  });
});

describe("labelExplanation", () => {
  it("names NCERT's labels for each letter", () => {
    expect(labelExplanation({ ncert_ref: "NCERT Biology Class 11, chapter 8, Figure 8.5", caption: "Mitochondrion", labels: { A: "Matrix", B: "Cristae" } })).toBe(
      "As labelled in NCERT Biology Class 11, chapter 8, Figure 8.5 (Mitochondrion): A – Matrix, B – Cristae.",
    );
  });
});
