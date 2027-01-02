/**
 * An AI's estimate of how hard an official question is, many questions in one request (pure apart from the AI call). Only an
 * estimate: it is labelled as such, and real answers of students (question_stats) go before it as soon as there are enough.
 */
import type { LLMProvider } from "@/lib/llm";
import { readItems } from "./batchSolver";

export const LEVELS = ["easy", "medium", "hard"] as const;
export type Level = (typeof LEVELS)[number];

const SYSTEM = `You rate how hard exam questions are for a well prepared Class 12 student sitting that exam (NEET, JEE Main or JEE Advanced).
1 = one remembered fact or one formula used directly. 2 = one short step of thinking after that. 3 = two or three steps, or close options. 4 = several ideas put together, or long work. 5 = needs an idea most students do not see in time.
Rate against other questions of the SAME exam and use the whole scale: about 1 in 5 questions belongs to each number.
Some texts were read by a machine from a picture and have broken formulas: rate what is clearly meant; use 0 if you cannot tell what is asked.
Reply with a JSON list only, one object per question: [{"n":1,"d":3}]`;

export interface RateItem {
  id: string;
  exam: string;
  text: string;
}

/** id → 0 (easy) to 1 (hard). Questions the AI could not judge are left out. */
export async function rateDifficulty(items: RateItem[], llm: LLMProvider): Promise<Map<string, number>> {
  const content = items.map((q, i) => `### ${i + 1} (${q.exam})\n${q.text.replace(/\s+/g, " ").slice(0, 700)}`).join("\n\n");
  const reply = readItems((await llm.complete({ system: SYSTEM, messages: [{ role: "user", content }], maxTokens: 300 + 20 * items.length, json: true, timeoutMs: 120_000 })).text);
  const out = new Map<string, number>();
  for (const r of reply) {
    const q = items[Number(r.n) - 1];
    const d = Number(r.d);
    if (q && Number.isInteger(d) && d >= 1 && d <= 5) out.set(q.id, (d - 1) / 4);
  }
  // the same number for everything is no rating
  return items.length >= 10 && new Set(out.values()).size < 3 ? new Map() : out;
}

/** 0–1 as three words; null = not rated yet. */
export const levelOf = (d: number | null | undefined): Level | null => (d == null ? null : d <= 0.3 ? "easy" : d <= 0.6 ? "medium" : "hard");
