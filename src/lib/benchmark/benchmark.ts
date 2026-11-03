import type { LLMProvider } from "@/lib/llm";
import type { OptionLabel } from "@/lib/types";

/**
 * Model benchmark: the same fixed questions go to any model through llm.ts and the answers are scored by code
 * (a letter is compared with the key). No model is ever the judge of correctness. Items come from approved
 * questions with an official key and no figure (scripts/benchmark/export_items.mjs), kept out of git in data/private/.
 */

export const LABELS: OptionLabel[] = ["A", "B", "C", "D"];

export interface BenchItem {
  id: string;
  subject: string;
  stem: string;
  options: Record<OptionLabel, string>;
  answer: OptionLabel;
}

export function validateItem(x: unknown): BenchItem | null {
  const o = x as Partial<BenchItem> | null;
  if (!o || typeof o.id !== "string" || typeof o.subject !== "string" || typeof o.stem !== "string" || !o.stem.trim()) return null;
  if (!o.answer || !LABELS.includes(o.answer)) return null;
  if (!o.options || LABELS.some((l) => typeof o.options![l] !== "string" || !o.options![l].trim())) return null;
  return { id: o.id, subject: o.subject, stem: o.stem, options: o.options, answer: o.answer };
}

export function parseItems(jsonl: string): { items: BenchItem[]; skipped: number } {
  const items: BenchItem[] = [];
  const seen = new Set<string>();
  let skipped = 0;
  for (const line of jsonl.split(/\r?\n/)) {
    if (!line.trim()) continue;
    let item: BenchItem | null = null;
    try {
      item = validateItem(JSON.parse(line));
    } catch {
      item = null;
    }
    if (!item || seen.has(item.id)) skipped++;
    else {
      seen.add(item.id);
      items.push(item);
    }
  }
  return { items, skipped };
}

export const BENCH_SYSTEM = "You are taking the NEET UG exam. Exactly one option is correct. Reply with only the letter A, B, C or D.";

export function buildPrompt(item: BenchItem): string {
  return `${item.stem.trim()}\n${LABELS.map((l) => `(${l}) ${item.options[l]}`).join("\n")}\n\nAnswer with one letter.`;
}

/** The chosen letter, or null when the reply names none or more than one. Accepts "B", "(b)", "Answer: B", "**B**". */
export function parseChoice(reply: string): OptionLabel | null {
  const t = reply.trim();
  const m = /^(?:\W*(?:the\s+)?(?:correct\s+)?(?:answer|option)?\s*(?:is)?\s*[:\-]?\s*)\(?([A-Da-d])\)?(?![A-Za-z])/i.exec(t);
  if (m) return m[1].toUpperCase() as OptionLabel;
  const all = new Set([...t.matchAll(/\(([A-D])\)/g)].map((x) => x[1]));
  return all.size === 1 ? ([...all][0] as OptionLabel) : null;
}

export interface ItemResult {
  id: string;
  subject: string;
  chosen: OptionLabel | null;
  correct: boolean;
  error?: string;
  inputTokens: number;
  outputTokens: number;
}

export interface GroupScore {
  n: number;
  correct: number;
  accuracy: number;
}

export interface BenchReport {
  model: string;
  n: number;
  correct: number;
  accuracy: number;
  /** Replies with no usable letter. Counted wrong. */
  unparsed: number;
  /** Calls that failed. Counted wrong. */
  errors: number;
  bySubject: Record<string, GroupScore>;
  inputTokens: number;
  outputTokens: number;
  results: ItemResult[];
}

const group = (rs: ItemResult[]): GroupScore => {
  const correct = rs.filter((r) => r.correct).length;
  return { n: rs.length, correct, accuracy: rs.length ? correct / rs.length : 0 };
};

export function scoreResults(model: string, results: ItemResult[]): BenchReport {
  const bySubject: Record<string, GroupScore> = {};
  for (const s of new Set(results.map((r) => r.subject))) bySubject[s] = group(results.filter((r) => r.subject === s));
  const total = group(results);
  return {
    model,
    n: total.n,
    correct: total.correct,
    accuracy: total.accuracy,
    unparsed: results.filter((r) => !r.error && r.chosen === null).length,
    errors: results.filter((r) => r.error).length,
    bySubject,
    inputTokens: results.reduce((n, r) => n + r.inputTokens, 0),
    outputTokens: results.reduce((n, r) => n + r.outputTokens, 0),
    results,
  };
}

/** Deterministic sample: the same seed and size always give the same items, so two models see the same questions. */
export function sampleItems(items: BenchItem[], size: number, seed = 1): BenchItem[] {
  let s = seed >>> 0 || 1;
  const rnd = () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 2 ** 32);
  const a = [...items].sort((x, y) => (x.id < y.id ? -1 : 1));
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a.slice(0, Math.max(0, size));
}

export async function runBenchmark(llm: LLMProvider, items: BenchItem[], opts: { model?: string; concurrency?: number; onProgress?: (done: number, total: number) => void } = {}): Promise<BenchReport> {
  const results: ItemResult[] = new Array(items.length);
  let next = 0;
  let done = 0;
  let modelName = opts.model ?? "default";
  const worker = async () => {
    for (;;) {
      const i = next++;
      if (i >= items.length) return;
      const it = items[i];
      try {
        const r = await llm.complete({ system: BENCH_SYSTEM, messages: [{ role: "user", content: buildPrompt(it) }], maxTokens: 16, temperature: 0, model: opts.model });
        modelName = r.model || modelName;
        const chosen = parseChoice(r.text);
        results[i] = { id: it.id, subject: it.subject, chosen, correct: chosen === it.answer, inputTokens: r.inputTokens, outputTokens: r.outputTokens };
      } catch (e) {
        results[i] = { id: it.id, subject: it.subject, chosen: null, correct: false, error: e instanceof Error ? e.message.slice(0, 120) : "failed", inputTokens: 0, outputTokens: 0 };
      }
      opts.onProgress?.(++done, items.length);
    }
  };
  await Promise.all(Array.from({ length: Math.max(1, Math.min(opts.concurrency ?? 4, 16)) }, worker));
  return scoreResults(modelName, results);
}

/** Models compared on the same items: who is right where the other is wrong, so a small gap is not over-read. */
export function compare(a: BenchReport, b: BenchReport) {
  const byId = new Map(b.results.map((r) => [r.id, r]));
  let bothRight = 0, onlyA = 0, onlyB = 0, bothWrong = 0;
  for (const r of a.results) {
    const o = byId.get(r.id);
    if (!o) continue;
    if (r.correct && o.correct) bothRight++;
    else if (r.correct) onlyA++;
    else if (o.correct) onlyB++;
    else bothWrong++;
  }
  const n = bothRight + onlyA + onlyB + bothWrong;
  // With few disagreements a gap is noise: only call it clear when it passes a sign test.
  const disagreements = onlyA + onlyB;
  const clear = disagreements >= 10 && Math.abs(onlyA - onlyB) > 1.96 * Math.sqrt(disagreements); // sign test at about 95%
  return { n, bothRight, onlyA, onlyB, bothWrong, clearDifference: clear };
}
