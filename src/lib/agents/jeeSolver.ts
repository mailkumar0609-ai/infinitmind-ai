/**
 * Solves an official JEE question from its picture (pure apart from the AI calls it is given).
 *   1. A solver sees only the picture, never the key, and returns steps and an answer.
 *   2. CODE compares the answer with the official key. Any difference: thrown away. The key is never changed (rule 5).
 *   3. A checker sees the picture and the steps and must find no mistake, because a right letter can come from wrong steps.
 *   4. CODE checks that every formula can be drawn.
 */
import katex from "katex";
import "katex/contrib/mhchem";
import type { LLMImage, LLMProvider } from "@/lib/llm";
import { acceptsNumeric, parseNumericKey } from "@/lib/numericAnswer";

export interface OfficialKey {
  /** one option letter */
  answer: string | null;
  /** accepted values or ranges */
  numeric: string | null;
  /** one or more correct: "A,C" or "A,C|A" */
  multi: string | null;
}
/** The key as stored beside a solution; the report shows a solution only while this still equals the question's key. */
export const keyText = (k: OfficialKey) => k.answer ?? k.numeric ?? k.multi;

/** Is the solver's own answer one the official key accepts? */
export function matchesKey(given: string, k: OfficialKey): boolean {
  const g = given.replace(/[()\s]/g, "");
  if (k.answer) return /^[A-D]$/.test(g) && k.answer.split(/[,|/]/).includes(g);
  if (k.multi) return k.multi.split("|").includes(g.split(",").sort().join(","));
  const key = parseNumericKey(k.numeric);
  return key !== null && acceptsNumeric(key, g);
}

/** Text whose every $formula$ can be drawn. */
export function drawable(text: string): boolean {
  const parts = text.split("$");
  if (parts.length % 2 === 0) return false;
  return parts.every((p, i) => {
    if (i % 2 === 0) return true;
    try {
      katex.renderToString(p, { throwOnError: true, strict: "ignore" });
      return true;
    } catch {
      return false;
    }
  });
}

const json = (text: string): Record<string, unknown> | null => {
  const m = text.match(/\{[\s\S]*\}/);
  try {
    return m ? JSON.parse(m[0]) : null;
  } catch {
    return null;
  }
};

const SOLVE = (chapters: string) => `You solve one IIT-JEE question shown in a picture and write the solution for a Class 12 student.
Rules:
- Work it out fully before you answer. Use every value and every label in the figure.
- 3 to 7 short numbered-style steps, each one line, in simple English. Say why, then calculate.
- Put all maths between single $ signs in LaTeX; chemical formulas as \\ce{...} inside $ signs.
- "answer": the option letter ("B"), all correct letters in order ("A,C") when one or more can be correct, or the number only ("12.5").
- "chapter": the id of the best chapter from this list: ${chapters}
- If a part of the picture cannot be read, set "answer" to "".
Reply with JSON only: {"chapter":"...","steps":["..."],"answer":"..."}  Escape every backslash as \\\\.`;

const CHECK = `You check a written solution of an IIT-JEE question against the picture of the question.
Look at each step: values read from the picture, formula, algebra, signs, units, and whether the steps really lead to the answer.
Also say whether the chapter fits. Reply with JSON only: {"ok":true|false,"chapterFits":true|false,"problem":"first mistake, or empty"}`;

export type JeeSolveResult = { ok: true; body: string; chapterId: string | null } | { ok: false; why: string };

export async function solveJee(
  q: { image: LLMImage; key: OfficialKey; chapters: { id: string; name: string }[] },
  llm: { solver: LLMProvider; checker: LLMProvider },
): Promise<JeeSolveResult> {
  const key = keyText(q.key);
  if (!key) return { ok: false, why: "no official key" };
  const first = json(
    (
      await llm.solver.complete({
        system: SOLVE(q.chapters.map((c) => `${c.id} ${c.name}`).join("; ")),
        messages: [{ role: "user", content: "Solve this question.", images: [q.image] }],
        maxTokens: 6000,
        json: true,
        timeoutMs: 110_000,
      })
    ).text,
  );
  const steps = Array.isArray(first?.steps) ? first.steps.filter((s): s is string => typeof s === "string" && s.trim() !== "").map((s) => s.replace(/^\s*\d+[.)]\s*/, "").trim()) : [];
  const answer = typeof first?.answer === "string" || typeof first?.answer === "number" ? String(first.answer) : "";
  if (steps.length < 2 || steps.length > 12 || !answer) return { ok: false, why: "no usable solution" };
  if (!matchesKey(answer, q.key)) return { ok: false, why: `answer ${answer.slice(0, 20)} is not the official key ${key}` };
  const body = [...steps.map((s, i) => `${i + 1}. ${s}`), `Answer: ${q.key.answer ? `(${answer.replace(/[()\s]/g, "")})` : answer}`].join("\n");
  if (body.length > 4000 || !drawable(body)) return { ok: false, why: "a formula cannot be drawn" };
  const chapter = q.chapters.find((c) => c.id === first?.chapter) ?? null;
  const second = json(
    (
      await llm.checker.complete({
        system: CHECK,
        messages: [{ role: "user", content: `Chapter: ${chapter?.name ?? "not given"}\n\nSolution:\n${body}`, images: [q.image] }],
        maxTokens: 3000,
        json: true,
        timeoutMs: 90_000,
      })
    ).text,
  );
  if (second?.ok !== true) return { ok: false, why: `checker: ${String(second?.problem ?? "no clear answer").slice(0, 150)}` };
  return { ok: true, body, chapterId: second.chapterFits === true && chapter ? chapter.id : null };
}
