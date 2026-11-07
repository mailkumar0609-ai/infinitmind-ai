/**
 * The NEET mistake map (pure, tested). For a past question: the idea it tests, and for each WRONG option the
 * misunderstanding that makes a student pick it — what a great teacher knows by heart after years of marking scripts.
 *
 *   trapRequest()      the writer sees the question, its official key and its NCERT lines (up to 5 questions a call)
 *   checkTraps()       code: exactly the wrong options are tagged, never the key; known kinds; sane lengths; no trap
 *                      that calls a wrong option right; a writer that doubts the key leaves the question untagged
 *   trapCheckRequest() a second AI, given the official key as correct, must agree that the idea fits the question and
 *                      each trap is a believable reason for picking that option
 * The official key is never changed or second-guessed here (CLAUDE.md rule 5); marking never reads this.
 */
import type { LLMRequest } from "@/lib/llm";
import { extractJson } from "./generator";

export const TRAP_KINDS = ["concept_confusion", "wrong_fact", "partial_knowledge", "misread", "calculation", "units", "formula", "reversed"] as const;
export type TrapKind = (typeof TRAP_KINDS)[number];
export interface Trap {
  label: string;
  kind: TrapKind;
  trap: string;
}
export interface TrapQuestion {
  id: string;
  stem: string;
  options: Record<string, string>;
  answer: string;
  ncert: string[];
}
export interface TaggedQuestion {
  idea: string;
  traps: Trap[];
}

export const TRAP_BATCH = 5;
const words = (s: string) => s.trim().split(/\s+/).filter(Boolean).length;

export function trapRequest(qs: TrapQuestion[]): LLMRequest {
  return {
    system: [
      "You are the most experienced NEET teacher in India. For each past NEET question below you get its OFFICIAL answer (always correct) and the NCERT lines it comes from.",
      "For each question write:",
      "- idea: the one idea the question tests, as a fact a student should remember (8 to 25 words).",
      "- traps: for EACH wrong option, why a real student picks it — the misunderstanding, not a restatement of the option (5 to 16 words). Write it as the student's mistake, e.g. 'Confuses the site of Calvin cycle (stroma) with light reaction (thylakoid)'.",
      `- kind of each trap, one of: ${TRAP_KINDS.join(", ")}.`,
      "Use the official answer as correct. Never say a wrong option is correct. If you think the official answer is wrong, return \"doubt\": true for that question and nothing else for it.",
      'Return JSON only: {"q":[{"id":"...","idea":"...","traps":[{"label":"B","kind":"concept_confusion","trap":"..."}]}]}',
    ].join("\n"),
    messages: [
      {
        role: "user",
        content: JSON.stringify(qs.map((q) => ({ id: q.id, question: q.stem, options: q.options, official_answer: q.answer, ncert: q.ncert.slice(0, 3) }))),
      },
    ],
    json: true,
    maxTokens: 4000,
    temperature: 0,
  };
}

export function parseTraps(raw: string): Map<string, { idea?: unknown; traps?: unknown; doubt?: unknown }> {
  const j = extractJson(raw) as { q?: { id?: unknown }[] } | null;
  const out = new Map<string, { idea?: unknown; traps?: unknown; doubt?: unknown }>();
  for (const r of j?.q ?? []) if (typeof r?.id === "string") out.set(r.id, r as { idea?: unknown; traps?: unknown; doubt?: unknown });
  return out;
}

const CLAIMS_RIGHT = /\b(is|are) (actually |also )?(correct|right|true)\b|\bcorrect (answer|option)\b|\bofficial (answer|key) is wrong\b/i;

/** Code checks; a clean TaggedQuestion, or why it is rejected. */
export function checkTraps(q: TrapQuestion, raw: { idea?: unknown; traps?: unknown; doubt?: unknown } | undefined): TaggedQuestion | { why: string } {
  if (!raw) return { why: "missing" };
  if (raw.doubt === true) return { why: "key doubt" };
  const idea = typeof raw.idea === "string" ? raw.idea.trim() : "";
  if (words(idea) < 5 || words(idea) > 32) return { why: "idea length" };
  const wrong = Object.keys(q.options).filter((l) => l !== q.answer).sort();
  const list = Array.isArray(raw.traps) ? (raw.traps as { label?: unknown; kind?: unknown; trap?: unknown }[]) : [];
  const traps: Trap[] = [];
  for (const t of list) {
    const label = String(t?.label ?? "").trim().toUpperCase();
    const text = typeof t?.trap === "string" ? t.trap.trim() : "";
    if (label === q.answer) return { why: "tagged the key" };
    if (!wrong.includes(label) || traps.some((x) => x.label === label)) return { why: "labels" };
    if (!TRAP_KINDS.includes(t?.kind as TrapKind)) return { why: "kind" };
    if (words(text) < 4 || words(text) > 22) return { why: "trap length" };
    if (CLAIMS_RIGHT.test(text)) return { why: "calls a wrong option right" };
    traps.push({ label, kind: t.kind as TrapKind, trap: text });
  }
  if (traps.map((t) => t.label).sort().join() !== wrong.join()) return { why: "labels" };
  return { idea, traps: traps.sort((a, b) => a.label.localeCompare(b.label)) };
}

export function trapCheckRequest(items: { q: TrapQuestion; tagged: TaggedQuestion }[]): LLMRequest {
  return {
    system: [
      "You check notes written for NEET questions. The official answer is correct; do not question it.",
      "For each question say ok = true only if BOTH: (1) the idea is what the question really tests and agrees with the official answer; (2) every trap is a believable reason a student would pick that wrong option, and none says or implies that option is right.",
      "Ignore style. Be strict about facts.",
      'Return JSON only: {"c":[{"id":"...","ok":true|false,"why":"<a few words when false>"}]} with every id exactly once.',
    ].join("\n"),
    messages: [
      {
        role: "user",
        content: JSON.stringify(items.map(({ q, tagged }) => ({ id: q.id, question: q.stem, options: q.options, official_answer: q.answer, idea: tagged.idea, traps: tagged.traps }))),
      },
    ],
    json: true,
    maxTokens: 1500,
    temperature: 0,
  };
}

export function parseTrapCheck(raw: string, ids: string[]): Map<string, string | null> {
  const out = new Map<string, string | null>(ids.map((id) => [id, "not checked"]));
  const j = extractJson(raw) as { c?: { id?: unknown; ok?: unknown; why?: unknown }[] } | null;
  for (const r of j?.c ?? []) if (typeof r?.id === "string" && out.has(r.id)) out.set(r.id, r.ok === true ? null : String(r.why ?? "rejected").slice(0, 120));
  return out;
}
