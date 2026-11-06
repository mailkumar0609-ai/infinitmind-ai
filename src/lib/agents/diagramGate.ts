/**
 * Quality gate for original diagram questions built from NCERT figures (scripts/ncert/diagram_questions.py). The KEY
 * is NCERT's own labelling read from the PDF; these checks decide only whether the question may go LIVE (rule 4):
 *   1. blind solve   the model sees the lettered figure, the question and the options, NOT the key, and must pick
 *                    the key (proves the letters point unambiguously to the right parts)
 *   2. strict check  a second, separate call looks at the figure with the key: letters legible, each letter on one
 *                    part, no label text left in the picture that gives the answer away, and the question is at NEET
 *                    level and in the NEET pattern compared with 3 REAL NEET diagram questions
 * Any doubt → not live. The key is never changed here.
 */
import type { LLMImage, LLMProvider } from "@/lib/llm";

export interface DiagramQ {
  stem: string;
  options: Record<"A" | "B" | "C" | "D", string>;
  key: "A" | "B" | "C" | "D";
  caption: string;
  image: LLMImage;
}

export interface RealExample {
  stem: string;
  options: string[];
}

export type GateResult = { pass: true } | { pass: false; why: string };

const json = (text: string): Record<string, unknown> | null => {
  const m = text.match(/\{[\s\S]*\}/);
  if (!m) return null;
  try {
    return JSON.parse(m[0]);
  } catch {
    return null;
  }
};

const optionText = (q: DiagramQ) => (["A", "B", "C", "D"] as const).map((l) => `(${l}) ${q.options[l]}`).join("\n");

export async function blindSolve(q: DiagramQ, llm: LLMProvider): Promise<"A" | "B" | "C" | "D" | null> {
  const r = await llm.complete({
    system: "You are a NEET Biology topper answering one question from the figure shown. Look only at the figure and your NCERT knowledge.",
    messages: [{ role: "user", images: [q.image], content: `${q.stem}\n\n${optionText(q)}\n\nReply with JSON only: {"answer": "A" | "B" | "C" | "D"}` }],
    maxTokens: 400,
    json: true,
  });
  const a = json(r.text)?.answer;
  return a === "A" || a === "B" || a === "C" || a === "D" ? a : null;
}

export async function strictCheck(q: DiagramQ, real: RealExample[], llm: LLMProvider): Promise<GateResult> {
  const examples = real.map((e, i) => `Real NEET question ${i + 1}: ${e.stem}\n${e.options.map((o, j) => `(${"ABCD"[j]}) ${o}`).join("\n")}`).join("\n\n");
  const r = await llm.complete({
    system: "You are a strict NEET paper setter reviewing a diagram question before students see it. Be strict: any doubt is a fail.",
    messages: [
      {
        role: "user",
        images: [q.image],
        content: `Figure (NCERT: ${q.caption}).\nQuestion: ${q.stem}\n${optionText(q)}\nKey: (${q.key})\n\n${examples}\n\nCheck the figure and the question. Reply with JSON only:
{"letters_clear": true if every letter A, B, C, D is printed legibly in the figure,
 "one_part_each": true if each letter clearly marks exactly one structure (by its position or leader line),
 "answer_given_away": true if any part name from the options is still written in the figure,
 "key_correct": true if the key is correct by NCERT,
 "neet_level": true if this is in the pattern and at the level of the real NEET questions above (not easier),
 "problem": "one sentence if anything is false/true where it should not be, else empty"}`,
      },
    ],
    maxTokens: 600,
    json: true,
  });
  const v = json(r.text);
  if (!v) return { pass: false, why: "checker reply was not JSON" };
  if (v.letters_clear !== true) return { pass: false, why: `letters not clear: ${v.problem ?? ""}`.trim() };
  if (v.one_part_each !== true) return { pass: false, why: `a letter is ambiguous: ${v.problem ?? ""}`.trim() };
  if (v.answer_given_away !== false) return { pass: false, why: `answer visible in the figure: ${v.problem ?? ""}`.trim() };
  if (v.key_correct !== true) return { pass: false, why: `checker doubts the key: ${v.problem ?? ""}`.trim() };
  if (v.neet_level !== true) return { pass: false, why: `below NEET level or off-pattern: ${v.problem ?? ""}`.trim() };
  return { pass: true };
}

/** Both checks, in order; the first failure ends it. */
export async function gateDiagram(q: DiagramQ, real: RealExample[], solver: LLMProvider, checker: LLMProvider): Promise<GateResult> {
  const a = await blindSolve(q, solver);
  if (a !== q.key) return { pass: false, why: a ? `blind solver chose (${a}), key is (${q.key})` : "blind solver gave no answer" };
  return strictCheck(q, real, checker);
}

/** The explanation stored with the question: NCERT's own labels for the four letters. */
export function labelExplanation(q: { ncert_ref: string; caption: string; labels: Record<string, string> }): string {
  return `As labelled in ${q.ncert_ref} (${q.caption}): ${Object.entries(q.labels).map(([k, v]) => `${k} – ${v}`).join(", ")}.`;
}
