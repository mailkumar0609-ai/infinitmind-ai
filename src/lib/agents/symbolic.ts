/**
 * Questions whose options are multiples of a symbol from the question, not numbers: "the new force is F/2, F/3, 3F/8,
 * F/4", "2q", "√2 v". The photo model often writes these in LaTeX (\frac{3F}{8}). CODE turns each option into its
 * coefficient (3F/8 → 0.375) by setting the symbol to 1, so the solver's ratio can be matched to an option exactly as a
 * number answer is. Nothing is guessed: if the options do not share exactly one symbol, this returns null.
 */
import { evaluate } from "./safeMath";

/** LaTeX maths → plain text the student can read and edit: \frac{3F}{8} → (3F)/(8), \sqrt{2} → sqrt(2). */
export function latexToPlain(s: string): string {
  let t = s.replace(/\$/g, "").replace(/\\left|\\right/g, "");
  for (let i = 0; i < 5 && /\\[dt]?frac\s*\{/.test(t); i++) {
    t = t.replace(/\\[dt]?frac\s*\{([^{}]*)\}\s*\{([^{}]*)\}/g, (_, a: string, b: string) => `${wrap(a)}/${wrap(b)}`);
  }
  t = t
    .replace(/\\sqrt\s*\{([^{}]*)\}/g, "sqrt($1)")
    .replace(/\\(times|cdot)/g, "×")
    .replace(/\\pi/g, "π")
    .replace(/\\,|\\;|\\!/g, " ")
    .replace(/[{}]/g, "");
  return t.replace(/\s+/g, " ").trim();
}
const wrap = (x: string) => (/^[\w.]+$/.test(x.trim()) ? x.trim() : `(${x.trim()})`);

const FUNCS = /\b(sqrt|pi)\b/g;

/** The single-letter (or letter+subscript) symbols in a plain option, ignoring sqrt/pi. */
function symbolsIn(text: string): string[] {
  return [...new Set(text.replace(FUNCS, " ").match(/[A-Za-z](?:_?[0-9a-z])?(?![A-Za-z])/g) ?? [])];
}

export interface SymbolicOptions {
  symbol: string;
  /** option label → coefficient of the symbol */
  values: Record<string, number>;
}

/**
 * Options that are all a number times the same symbol from the question. At least one option must use the symbol as a
 * variable (F/2, alone, in a fraction), not as a unit after a number ("2 F" farad stays a number answer).
 */
export function symbolicOptions(options: { label: string; text: string }[], question: string): SymbolicOptions | null {
  if (options.length < 2) return null;
  const plain = options.map((o) => ({ label: o.label, text: latexToPlain(o.text).replace(/√\s*\(?([\d.]+)\)?/g, "sqrt($1)").replace(/π/g, "pi") }));
  const sets = plain.map((o) => symbolsIn(o.text));
  if (sets.some((s) => s.length !== 1) || new Set(sets.map((s) => s[0])).size !== 1) return null;
  const symbol = sets[0][0];
  const esc = symbol.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  if (!new RegExp(`(^|[^A-Za-z])${esc}(?![A-Za-z])`).test(question)) return null;
  // apart from the symbol, an option may hold only numbers, operators, brackets, sqrt and pi
  const rest = new RegExp(`(?<![A-Za-z])${esc}(?![A-Za-z0-9_])`, "g");
  if (plain.some((o) => !/^[\d.\s+\-*/^()×]*$/.test(o.text.replace(rest, "").replace(FUNCS, "")))) return null;
  const asUnit = new RegExp(`^\\s*[\\d.]+\\s+${esc}\\s*$`);
  if (plain.every((o) => asUnit.test(o.text))) return null;
  const values: Record<string, number> = {};
  for (const o of plain) {
    const expr = o.text
      .replace(new RegExp(`(?<![A-Za-z])${esc}(?![A-Za-z0-9_])`, "g"), "(1)")
      .replace(/×/g, "*")
      .replace(/(\d|\))\s*(?=\(|sqrt|pi)/g, "$1*");
    try {
      values[o.label] = evaluate(expr);
    } catch {
      return null;
    }
  }
  return { symbol, values };
}
