/**
 * Matching a photographed question to questions already in the bank, with no model call. Pure functions: the database
 * query that finds candidates lives in rag/server.ts. A match needs the same numbers (a question with 2 kg and 3 kg is
 * not the one with 4 kg) and most of the same words; anything less is "no match" and the photo goes to the solver.
 */

export const MATCH_MIN_WORDS = 0.72; // share of the shorter question's words also found in the other
const STOP = new Set(["the", "a", "an", "of", "is", "are", "and", "or", "to", "in", "on", "at", "by", "for", "with", "from", "be", "its", "it", "this", "that", "which", "what", "find", "calculate", "if", "as"]);

export function normalise(text: string): string {
  return text
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[⁰¹²³⁴⁵⁶⁷⁸⁹]/g, (c) => "0123456789"["⁰¹²³⁴⁵⁶⁷⁸⁹".indexOf(c)])
    .replace(/\s+/g, " ")
    .trim();
}

export function wordSet(text: string): Set<string> {
  return new Set((normalise(text).match(/[a-z]{3,}/g) ?? []).filter((w) => !STOP.has(w)));
}

export function numberSet(text: string): string[] {
  return [...new Set((normalise(text).match(/\d+(?:\.\d+)?/g) ?? []).map((n) => String(Number(n))))].sort();
}

/** Share of the smaller word set found in the larger one (0–1). */
export function wordOverlap(a: string, b: string): number {
  const A = wordSet(a);
  const B = wordSet(b);
  if (A.size === 0 || B.size === 0) return 0;
  let common = 0;
  for (const w of A) if (B.has(w)) common++;
  return common / Math.min(A.size, B.size);
}

/** Distinctive words to search the bank with: the longest ones first, at most 4. */
export function searchTerms(text: string): string[] {
  return [...wordSet(text)].sort((a, b) => b.length - a.length).slice(0, 4);
}

export interface BankCandidate {
  id: string;
  stem: string;
  answer: string | null;
  options: { label: string; text: string }[];
}

export interface BankMatch {
  id: string;
  answer: string;
  /** the bank's option text for the correct label */
  answerText: string | null;
}

/** Best candidate that is the same question, or null. Answers are used only when the bank has one (rule 5). */
export function bestMatch(question: string, candidates: BankCandidate[]): BankMatch | null {
  const nums = numberSet(question);
  let best: { c: BankCandidate; score: number } | null = null;
  for (const c of candidates) {
    if (!c.answer || !/^[A-D]$/.test(c.answer)) continue; // no official key, no match
    if (JSON.stringify(numberSet(c.stem)) !== JSON.stringify(nums)) continue;
    const score = wordOverlap(question, c.stem);
    if (score >= MATCH_MIN_WORDS && (!best || score > best.score)) best = { c, score };
  }
  if (!best) return null;
  return { id: best.c.id, answer: best.c.answer!, answerText: best.c.options.find((o) => o.label === best!.c.answer)?.text ?? null };
}
