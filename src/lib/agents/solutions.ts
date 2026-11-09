/**
 * Worked solutions for past-paper questions, written ahead of time so every student sees them at once (no tap, no
 * AI limit). Two kinds, each with its own proof:
 *   calculation  the model writes the steps; CODE evaluates every step (calcSteps, never eval), checks every number
 *                comes from the question or a standard NEET constant, and matches the result to exactly one option
 *                (photoDoubt.verifySolution, also for symbol, formula and ratio options and DC circuits). It is kept
 *                ONLY when the option the code computed is the OFFICIAL key. One retry with the code's exact finding.
 *   concept      the NCERT-grounded explanation (explainer.ts): cited NCERT passages + a separate second check.
 * The key is never decided or changed here (CLAUDE.md rule 5); anything that fails is not shown (rule 4).
 */
import type { LLMProvider } from "@/lib/llm";
import { solveRequest, verifySolution, type Transcription } from "./photoDoubt";
import { optionValue } from "./optionValue";
import { symbolicOptions } from "./symbolic";
import { formulaOptions } from "./formula";

export interface PastQuestion {
  stem: string;
  options: { label: string; text: string }[];
  /** official key, A–D */
  key: string;
}

/** A calculation question: most options are numbers, multiples of a symbol, or formulas in the question's letters. */
export function isCalculation(q: PastQuestion): boolean {
  const numeric = q.options.filter((o) => optionValue(o.text) !== null).length;
  return numeric >= 3 || symbolicOptions(q.options, q.stem) !== null || formulaOptions(q.options, q.stem) !== null;
}

export type SolveResult = { ok: true; steps: string[]; unit: string } | { ok: false; why: string };

export async function solveCalculation(q: PastQuestion, llm: LLMProvider, model?: string): Promise<SolveResult> {
  const t: Transcription = { readable: true, science: true, kind: "numerical", question: q.stem, options: q.options };
  const req = { ...solveRequest(t, "en"), ...(model ? { model } : {}) };
  const first = (await llm.complete(req)).text;
  let out = verifySolution(first, t);
  if (out.kind !== "numerical" && out.problem) {
    const retry = await llm.complete({ ...req, messages: [...req.messages, { role: "assistant", content: first }, { role: "user", content: `${out.problem} Reply with the corrected JSON only.` }] });
    out = verifySolution(retry.text, t);
  }
  if (out.kind !== "numerical") return { ok: false, why: `not verified (${out.reason})` };
  if (!out.matchedOption) return { ok: false, why: "no option matched" };
  if (out.matchedOption !== q.key) return { ok: false, why: `code got (${out.matchedOption}), official key is (${q.key})` };
  return { ok: true, steps: out.steps, unit: out.unit };
}

/** The text stored and shown: numbered steps (values computed by code) and the answer. */
export function calculationBody(q: PastQuestion, steps: string[]): string {
  const answer = q.options.find((o) => o.label === q.key)?.text ?? "";
  // a step that only writes down a given value ("l1 = 50 = 50") is shown once ("l1 = 50")
  const tidy = (s: string) => s.replace(/= (-?[\d.]+(?:e[+-]?\d+)?) = \1$/i, "= $1");
  return [...steps.map((s, i) => `${i + 1}. ${tidy(s)}`), `Answer: (${q.key}) ${answer}`].join("\n");
}

/**
 * Which earlier failures block a question and which get one more try under newer checks: a failure recorded under
 * the current checks version blocks; an older one is retried once; "code got (X), official key is (Y)" always blocks
 * (the official key is never changed, rule 5).
 */
export function partitionFailures(rows: { q?: string; why?: string; v?: number }[], version: number): { blocked: Set<string>; retry: Set<string> } {
  const blocked = new Set<string>();
  const retry = new Set<string>();
  for (const d of rows) {
    if (!d?.q) continue;
    if ((d.v ?? 1) >= version || d.why?.startsWith("code got")) blocked.add(d.q);
    else retry.add(d.q);
  }
  for (const q of blocked) retry.delete(q);
  return { blocked, retry };
}

/** Errors from the AI service itself (rate limit, overload, timeout): never recorded against the question. */
export const TRANSIENT = /\b(429|500|502|503|504)\b|rate.?limit|quota|overload|unavailable|timed? ?out|ETIMEDOUT|ECONNRESET|fetch failed/i;

/**
 * Stop a run early when a kind of solution almost never passes (so a bad prompt or checker cannot burn the budget, as
 * the lesson loop did on 8 Nov 2026): after at least `min` attempts, fewer than 1 in 4 passing.
 */
export const lowYield = (attempts: number, passes: number, min = 8) => attempts >= min && passes * 4 < attempts;
