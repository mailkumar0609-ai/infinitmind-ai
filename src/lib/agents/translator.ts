/**
 * Hindi translator (pure, tested). Questions, worked solutions and revision sheets are written in English; Hindi-medium
 * students read them in Hindi. A Hindi text goes live only when it passes BOTH:
 *   code   checkTranslation(): every number (incl. sub/superscripts), symbol (Greek letters, arrows, operators, units
 *          written in Latin) and list/option label of the English is still there, the text is really Devanagari, and
 *          the length is sane. A changed number or a lost "(iii)" is a changed question.
 *   model  backCheckRequest(): a second AI reads English and Hindi side by side and must say they mean the same
 *          (negations NOT/EXCEPT/incorrect, which statement is true, every value). One "no" keeps the English.
 * The English stays the original: answer keys and marking never read the Hindi (CLAUDE.md rules 2 and 5).
 */
import type { LLMRequest } from "@/lib/llm";
import { extractJson } from "./generator";

export type TranslateKind = "question" | "option" | "solution" | "sheet" | "line" | "trap" | "note";
export interface TranslateItem {
  id: string;
  text: string;
}

/** Up to this many items / characters in one AI call (keeps replies well inside the output limit). */
export const BATCH_ITEMS = 12;
export const BATCH_CHARS = 3500;

export function batches(items: TranslateItem[]): TranslateItem[][] {
  const out: TranslateItem[][] = [];
  let cur: TranslateItem[] = [];
  let size = 0;
  for (const it of items) {
    if (cur.length && (cur.length >= BATCH_ITEMS || size + it.text.length > BATCH_CHARS)) {
      out.push(cur);
      cur = [];
      size = 0;
    }
    cur.push(it);
    size += it.text.length;
  }
  if (cur.length) out.push(cur);
  return out;
}

const STYLE: Record<TranslateKind, string> = {
  question: "NEET exam questions. Write them the way the official NTA Hindi paper does: formal, exam Hindi (e.g. 'निम्नलिखित में से कौन-सा कथन सही है?').",
  option: "answer options of NEET exam questions, short, in the official NTA Hindi paper style.",
  solution: "worked solutions of NEET questions, simple Hindi a Class 11-12 student understands.",
  sheet: "revision-sheet points for NEET students, simple and crisp Hindi.",
  line: "lines from the NCERT textbook, in the style of the NCERT Hindi-medium book.",
  note: "lines of JEE chapter notes (Mathematics, Physics, Chemistry), simple and exact Hindi a Class 11-12 student understands.",
  trap: "short notes on why a student picks a wrong option in a NEET question, simple Hindi.",
};

export function translateRequest(items: TranslateItem[], kind: TranslateKind): LLMRequest {
  return {
    system: [
      `You translate ${STYLE[kind]} English → Hindi (Devanagari).`,
      "Rules:",
      "1. Keep EXACTLY as written: every number, unit (m s⁻¹, mol, K), formula, chemical formula (H₂O, CO₂), symbol (α, θ, Δ, →, ⇌, ×, °), equation, everything between $ signs (LaTeX, backslashes included), option/list label ((a), (i), A., Statement I), scientific name (Homo sapiens), and **bold** markers.",
      "2. Technical terms: use the standard NCERT Hindi term, followed by the English term in brackets the first time, e.g. 'प्रकाश-संश्लेषण (photosynthesis)'. If there is no common Hindi term, keep the English word.",
      "3. Keep the meaning exact: NOT, EXCEPT, incorrect, false, only, all, none must stay as strong in Hindi (नहीं, को छोड़कर, गलत, असत्य, केवल, सभी, कोई नहीं). Do not add, drop, explain or answer anything.",
      "4. Keep line breaks as they are.",
      'Return JSON only: {"t":[{"id":"<id>","hi":"<Hindi>"}]} with every id exactly once.',
    ].join("\n"),
    messages: [{ role: "user", content: JSON.stringify(items.map((i) => ({ id: i.id, en: i.text }))) }],
    json: true,
    maxTokens: 8000,
    temperature: 0,
  };
}

export function parseTranslations(raw: string, ids: string[]): Map<string, string> {
  const out = new Map<string, string>();
  const j = extractJson(raw) as { t?: { id?: unknown; hi?: unknown }[] } | null;
  const want = new Set(ids);
  for (const r of j?.t ?? []) if (typeof r?.id === "string" && typeof r.hi === "string" && want.has(r.id) && r.hi.trim()) out.set(r.id, r.hi.trim());
  return out;
}

const SUBSUP: Record<string, string> = Object.fromEntries(
  [..."₀₁₂₃₄₅₆₇₈₉"].map((c, i) => [c, String(i)]).concat([..."⁰¹²³⁴⁵⁶⁷⁸⁹"].map((c, i) => [c, String(i)])),
);
const ascii = (s: string) => s.replace(/[₀-₉⁰-⁹]/g, (c) => SUBSUP[c] ?? c);
const sorted = (xs: string[]) => [...xs].sort().join(" ");
const numbers = (s: string) => ascii(s).match(/\d+(?:\.\d+)?/g) ?? [];
// Greek letters, arrows, operators and signs that carry meaning in a question
const symbols = (s: string) => s.match(/[α-ωΑ-Ω∆→←↔⇌⇒×÷±≤≥≠≈∝∞√∫∑°%=<>+]/g) ?? [];
// option / list labels: (a) (iv) (A) — Roman numerals up to viii
const labels = (s: string) => s.match(/\((?:[a-hA-H]|i{1,3}|iv|v|vi{1,3}|ix|x)\)/g) ?? [];
/** The LaTeX parts between $ signs. */
const formulas = (s: string) => s.match(/\$[^$]+\$/g) ?? [];
const devanagari = (s: string) => (s.match(/[ऀ-ॿ]/g) ?? []).length;
const latinLetters = (s: string) => (s.match(/[A-Za-z]/g) ?? []).length;

/** Code checks; null = passed, else what is wrong. */
export function checkTranslation(en: string, hi: string): string | null {
  const words = en.trim().split(/\s+/).length;
  if (!hi.trim()) return "empty";
  if (sorted(formulas(en)) !== sorted(formulas(hi)) || (en.match(/\$/g) ?? []).length !== (hi.match(/\$/g) ?? []).length) return "formula changed";
  if (sorted(numbers(en)) !== sorted(numbers(hi))) return "numbers changed";
  if (sorted(symbols(en)) !== sorted(symbols(hi))) return "symbols changed";
  if (sorted(labels(en)) !== sorted(labels(hi))) return "labels changed";
  if ((en.match(/\n/g) ?? []).length !== (hi.match(/\n/g) ?? []).length) return "lines changed";
  if ((en.match(/\*\*/g) ?? []).length !== (hi.match(/\*\*/g) ?? []).length) return "bold changed";
  // a formula, a name or a one-word option may stay as it is; a sentence must be Hindi
  if (words >= 4 && devanagari(hi) < Math.max(4, latinLetters(hi.replace(/\$[^$]+\$/g, "")) * 0.6)) return "not Hindi";
  const plain = (x: string) => x.replace(/\$[^$]+\$/g, "").length;
  const r = plain(hi) / Math.max(1, plain(en));
  if (words >= 4 && (r < 0.5 || r > 3)) return "length";
  return null;
}

export function backCheckRequest(pairs: { id: string; en: string; hi: string }[]): LLMRequest {
  return {
    system: [
      "You check Hindi translations of NEET study material. For each item compare the English and the Hindi.",
      "same = true only if a student reading the Hindi would understand exactly what the English says: the same facts, the same values, the same negation (NOT / EXCEPT / incorrect / false), the same statements, and — for a question or option — the same correct answer.",
      "Ignore style and word choice. A technical term kept in English is fine.",
      "Do NOT judge whether a statement is scientifically true: questions and options contain false statements on purpose. Only check that the Hindi says the same thing as the English, true or false.",
      'Return JSON only: {"c":[{"id":"<id>","same":true|false,"why":"<a few words when false>"}]} with every id exactly once.',
    ].join("\n"),
    messages: [{ role: "user", content: JSON.stringify(pairs) }],
    json: true,
    maxTokens: 1500,
    temperature: 0,
  };
}

/** id → null when the checker agreed, else the reason. An id the checker skipped counts as not agreed. */
export function parseBackCheck(raw: string, ids: string[]): Map<string, string | null> {
  const out = new Map<string, string | null>(ids.map((id) => [id, "not checked"]));
  const j = extractJson(raw) as { c?: { id?: unknown; same?: unknown; why?: unknown }[] } | null;
  for (const r of j?.c ?? []) if (typeof r?.id === "string" && out.has(r.id)) out.set(r.id, r.same === true ? null : String(r.why ?? "meaning differs").slice(0, 120));
  return out;
}

/** A short stable hash of the English, so an edited text is translated again. */
export function sourceHash(text: string): string {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return (h >>> 0).toString(36) + text.length.toString(36);
}
