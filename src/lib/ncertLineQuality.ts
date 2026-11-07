/**
 * Is an NCERT line usable as a stand-alone fact (revision sheet, Learn first, AI sheet input)? The NCERT PDFs give some
 * lines that read badly out of context: equations flattened into scattered symbols, exercise and example questions,
 * figure captions, and lines cut at "…in Eq.". Those stay in the reader (with the equation images) but are never shown
 * alone or given to the AI as a fact. Pure and tested on real lines.
 */
import { formatScience, subjectOfId } from "@/lib/ncertClean";

export type LineIssue = "garbled_math" | "question" | "caption" | "example" | "cut_off" | "too_short" | "too_long" | "needs_context" | "needs_figure";

const PRIVATE_OR_BOX = /[-�■□]/;
const OPERATORS_TOUCH = /(^|\s)[+\-–=×÷]\s*[+=]\s|\(\s*\)/;
const EQ_NUMBER_START = /^\s*\(?\d+\.\d+[a-z]?\)?\s*[:,]/;

/** Figure numbers a line refers to ("as shown in Fig. 3.18(a1)", "(Figure 8.8)") → ["3.18", "8.8"]. */
export function figureRefs(text: string): string[] {
  return [...new Set([...text.matchAll(/\bfig(?:ure)?s?\.?\s*(\d+\.\d+)/gi)].map((m) => m[1]))];
}

/**
 * Display clean-up: stray markdown asterisks, list numbers left at the end ("… diamagnetic. 2."), spacing. With the
 * line's (or chapter's) id, also the symbols: arrows, primes, ×, unit vectors, powers of ten, units, formulas, ions.
 */
export function cleanLine(raw: string, id?: string): string {
  return (id ? formatScience(raw, subjectOfId(id)) : raw)
    .replace(/\*\*/g, "")
    .replace(/\s+\d{1,2}\.\s*$/, "")
    .replace(/\s+([.,;:])/g, "$1")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * opts.alone: the line will be shown on its own (sheet list), so a line that leans on the one before it ("So …",
 * "It is …") is not used; the AI writer, which sees the lines in book order and is checked, may use them.
 */
export function lineIssue(raw: string, opts: { alone?: boolean; figures?: Set<string> } = {}): LineIssue | null {
  const text = cleanLine(raw);
  const words = text.split(" ");
  if (words.length < 5) return "too_short";
  if (words.length > 55) return "too_long";
  // control characters and dingbats are symbols the PDF lost ("id (= ✒0 (d✂E/dt))"); "R¢¢¢¢¢¢" is a broken formula
  if (/[\u0080-\u009F\u2700-\u27BF∫]|¢{3,}/.test(text)) return "garbled_math";
  // a unit-vector hat left on its own ("ˆ ˆ ˆ,, i j k", "Qq r ˆ"): the vector it belongs to is lost
  if (/(^|[\s,])ˆ(?=[\s,.]|$)/.test(text)) return "garbled_math";
  // a worked example or exercise pasted into the text ("… EXAMPLE 1.5 In the same way …", "Problem 7.10 …")
  if (/\b(example|problem)\s+\d+\.\d+\b/i.test(text)) return "example";
  // a structural formula drawn with lines ("CH3CH2CHCH2 _ CH3"); a blank to fill ("contains ___.") is a question
  if (/_{3,}/.test(text)) return "question";
  if (/(^|\s)_(\s|$)/.test(text)) return "garbled_math";
  // a flattened power or subscript next to = or + ("v2 = u2 + 2as", "x0 = 0"): v², v₀ or v_2 cannot be told apart
  if (/(?:^|[\s(])[A-Za-zθωλφ][0-9](?=\s*[=+])|[=+]\s*[A-Za-zθωλφ][0-9](?=[\s),.;]|$)/.test(text)) return "garbled_math";
  if (PRIVATE_OR_BOX.test(text) || OPERATORS_TOUCH.test(text) || EQ_NUMBER_START.test(text)) return "garbled_math";
  // a flattened equation: many one-letter tokens (symbols scattered from a formula)
  const singles = words.filter((w) => /^[A-Za-zθµαβγλπσωΔ∆]$/.test(w) && !/^(a|A|I)$/.test(w)).length;
  if (words.length >= 8 && singles / words.length > 0.25) return "garbled_math";
  // a lone accented letter is a symbol the PDF could not convert ("bond order is ô (4 – 2) 1")
  if (words.some((w) => /^[\u00C0-\u00D6\u00D8-\u00F6\u00F8-\u00FF]$/.test(w))) return "garbled_math";
  // a symbol the PDF turned into a letter English NCERT never uses ("Δt Ž 0" for "Δt → 0"), or an accented letter stuck
  // to a symbol or digit ("Δtô")
  if (/[\u0100-\u024F]/.test(text) || /[ΔδθΘ∆0-9][\u00C0-\u00D6\u00D8-\u00F6\u00F8-\u00FF]/.test(text)) return "garbled_math";
  // a figure or table caption run into the text ("… Cholesterol Figure 8.4 Fluid mosaic model …")
  if (/(^|[^(])\b(fig(ure)?\.?|table)\s*\d+\.\d+\s+[A-Z]/i.test(text) && !/^\s*\(/.test(text)) return "caption";
  if (/^\s*(fig(ure)?\.?|table)\s*\d/i.test(text)) return "caption";
  if (/\?\s*$/.test(text) || /^\s*(?:\(?[a-h]\)\s|(?:find|calculate|show that|prove|determine|estimate|explain|what|why|how|which|suppose|neglecting|consider|answer|solution|example|let us|let)\b)/i.test(text)) return "question";
  if (/\b(in|from|of|see|using|by) eq(n|uation)?s?\.?\s*$|\beq\.\s*$|\bas shown in\s*$|[,:;–-]\s*$/i.test(text)) return "cut_off";
  const hasValue = /\d+(\.\d+)?\s*(m|s|km|kg|g|cm|mm|n|j|w|v|a|k|°|mol|m s|km h|km\/h|m\/s)\b/i.test(text);
  if (hasValue && /\b(is thrown|is fired|is dropped|is projected|is moving|moves with|starts|start blowing|blowing|travels|is released|is kicked|a (boy|girl|man|woman|person|car|boat|ball|stone|train|cyclist|swimmer|bullet|body|particle|player))\b/i.test(text)) return "example";
  // a worked calculation ("ω = 2π/T = 2π × 7/100 = 0.44 rad/s …")
  if ((text.match(/=/g) ?? []).length >= 2 && /\d/.test(text)) return "example";
  // shown alone, a line that needs its figure must have it (the sheet shows the figure under the line)
  if (opts.alone && opts.figures && figureRefs(text).some((f) => !opts.figures!.has(f))) return "needs_figure";
  if (opts.alone && /\(\s*[a-d]\d?\s*\)\s*(to|and)\s*\(\s*[a-d]/i.test(text) && figureRefs(text).length === 0) return "needs_context";
  if (opts.alone && /^(it|its|they|their|these|this|those|so|hence|thus|therefore|as a result|while|similarly|also|here|such)\b/i.test(text)) return "needs_context";
  return null;
}

export const usableLine = (text: string, opts: { alone?: boolean; figures?: Set<string> } = {}) => lineIssue(text, opts) === null;
