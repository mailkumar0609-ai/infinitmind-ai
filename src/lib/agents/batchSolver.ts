/**
 * Solves several official questions in one AI request (pure apart from the AI calls it is given). The proof is the same as
 * in jeeSolver.ts: a solver that never sees the key, CODE that compares its answer with the official key (never changed,
 * rule 5), a second model that must find no mistake, and CODE that checks that every formula can be drawn.
 * One request for many questions, because the free services count requests, not words.
 */
import type { LLMImage, LLMProvider } from "@/lib/llm";
import { drawable, keyText, matchesKey, type OfficialKey } from "./jeeSolver";

export interface BatchItem {
  id: string;
  /** question and options as text; empty when the picture holds everything */
  text: string;
  image?: LLMImage;
  key: OfficialKey;
}
export type BatchResult = { ok: true; body: string } | { ok: false; why: string };

/** All JSON objects of a reply, also when it was cut off in the middle of the list. */
export function readItems(text: string): Record<string, unknown>[] {
  const out: Record<string, unknown>[] = [];
  let depth = 0;
  let start = -1;
  let inString = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (inString) {
      if (c === "\\") i++;
      else if (c === '"') inString = false;
    } else if (c === '"') inString = depth > 0;
    else if (c === "{") {
      if (depth++ === 0) start = i;
    } else if (c === "}" && depth > 0 && --depth === 0) {
      const raw = text.slice(start, i + 1);
      // second try: LaTeX written with single backslashes ("\sqrt") is not valid JSON
      for (const t of [raw, raw.replace(/\\(?!["\\/])/g, "\\\\")]) {
        try {
          out.push(JSON.parse(t));
          break;
        } catch {
          // one broken object does not spoil the others
        }
      }
    }
  }
  return out;
}

const SOLVE = `You solve exam questions of NEET and IIT-JEE and write a short explanation of each for a Class 12 student.
For every question:
- Work it out fully before you answer. Use only what the question gives and standard NCERT-level facts.
- 2 to 6 short steps, each one line, in simple English. Calculation: say which law, then put in the values. Fact question: say the fact that decides it, and in one step why the other options are wrong.
- Write only what you are sure is true. Do not mention exam years, books, page numbers or "the key".
- Put all maths between single $ signs in LaTeX; chemical formulas as \\ce{...} inside $ signs. No other markup.
- "answer": the option letter ("B"); all correct letters in order ("A,C") when one or more can be correct; or the number only ("12.5") when there are no options.
- If a question or picture cannot be read or has no right option, set "answer" to "".
Reply with a JSON list only, one object per question: [{"n":1,"steps":["..."],"answer":"..."}]  Escape every backslash as \\\\.`;

const CHECK = `You check written explanations of exam questions. Be strict: students will learn from them.
For each one look at every step: facts, values taken from the question or picture, formula, algebra, signs, units, what is said about the other options, and whether the steps really lead to the answer.
"ok" is false if any statement is wrong or misleading, even when the final answer is right.
Reply with a JSON list only, one object per explanation: [{"n":1,"ok":true|false,"problem":"first mistake, or empty"}]`;

/** The questions as one message; pictures are attached in order and named in the text. */
function ask(items: { item: BatchItem; body?: string }[]) {
  const images: LLMImage[] = [];
  const parts = items.map(({ item, body }, i) => {
    if (item.image) images.push(item.image);
    return `### Question ${i + 1}${item.image ? ` (picture ${images.length})` : ""}\n${item.text}${body ? `\nExplanation:\n${body}` : ""}`;
  });
  return { role: "user" as const, content: parts.join("\n\n"), ...(images.length ? { images } : {}) };
}

/** "$P_out$" is drawn as P with a small o and then "ut": words after _ or ^ get braces. Only inside formulas. */
export const tidyMath = (s: string) => s.split("$").map((p, i) => (i % 2 ? p.replace(/([A-Za-z}])_([A-Za-z]{2,})(?![A-Za-z{])/g, "$1_{\\text{$2}}") : p)).join("$");

export function bodyOf(raw: Record<string, unknown> | undefined, key: OfficialKey): BatchResult {
  const steps = Array.isArray(raw?.steps) ? raw.steps.filter((s): s is string => typeof s === "string" && s.trim() !== "").map((s) => s.replace(/^\s*\d+[.)]\s+/, "").replace(/\s*\n\s*/g, " ").trim()).map(tidyMath) : [];
  const answer = typeof raw?.answer === "string" || typeof raw?.answer === "number" ? String(raw.answer).trim() : "";
  if (steps.length < 1 || steps.length > 12 || !answer) return { ok: false, why: "no usable solution" };
  if (!matchesKey(answer, key)) return { ok: false, why: `answer ${answer.slice(0, 20)} is not the official key ${keyText(key)}` };
  const clean = answer.replace(/[()\s]/g, "");
  const body = [...steps.map((s, i) => `${i + 1}. ${s}`), `Answer: ${/^[A-D](,[A-D])*$/.test(clean) ? `(${clean})` : clean}`].join("\n");
  return body.length > 4000 || !drawable(body) ? { ok: false, why: "a formula cannot be drawn" } : { ok: true, body };
}

/** Step 1: the solver, blind. ok = its answer equals the official key and every formula can be drawn. */
export async function solveItems(items: BatchItem[], solver: LLMProvider, timeoutMs = 85_000): Promise<Map<string, BatchResult>> {
  const solved = readItems((await solver.complete({ system: SOLVE, messages: [ask(items.map((item) => ({ item })))], maxTokens: 1000 + 900 * items.length, json: true, timeoutMs })).text);
  return new Map(items.map((item, i) => [item.id, bodyOf(solved.find((s) => Number(s.n) === i + 1), item.key)]));
}

/** Step 2: another model reads the explanations. null = no mistake found, undefined = it said nothing about this one. */
export async function checkItems(drafts: { item: BatchItem; body: string }[], checker: LLMProvider, timeoutMs = 75_000): Promise<Map<string, string | null | undefined>> {
  const verdicts = readItems((await checker.complete({ system: CHECK, messages: [ask(drafts)], maxTokens: 500 + 150 * drafts.length, json: true, timeoutMs, lowEffort: true })).text);
  return new Map(
    drafts.map(({ item }, i) => {
      const v = verdicts.find((x) => Number(x.n) === i + 1);
      return [item.id, v?.ok === true ? null : v?.ok === false ? String(v.problem || "a mistake, not named").slice(0, 150) : undefined];
    }),
  );
}

/** Both steps in one go. */
export async function solveBatch(items: BatchItem[], llm: { solver: LLMProvider; checker: LLMProvider }): Promise<Map<string, BatchResult>> {
  const out = await solveItems(items, llm.solver);
  const right = items.flatMap((item) => {
    const r = out.get(item.id)!;
    return r.ok ? [{ item, body: r.body }] : [];
  });
  if (!right.length) return out;
  for (const [id, why] of await checkItems(right, llm.checker)) if (why !== null) out.set(id, { ok: false, why: `checker: ${why ?? "no clear answer"}` });
  return out;
}
