/**
 * What an answer option is worth, read by CODE, for every option style NEET uses in Physics, Chemistry and Biology:
 * plain numbers with units ("2.5 m/s"), powers of ten ("6.6 × 10⁻³⁴ J s", "2 x 10^-3"), fractions ("3/4"), roots and π
 * ("2√2", "1/√2", "π/2 rad"), words ("zero", "half"), percentages ("25%") and ratios ("1 : 2", "9:3:3:1").
 * The leading numeric expression is evaluated with the safe calculator; the unit after it is ignored. A wrong reading
 * here would hide a correct answer (or match a wrong one), so anything unclear returns null.
 */
import { evaluate } from "./safeMath";

const SUP: Record<string, string> = { "⁰": "0", "¹": "1", "²": "2", "³": "3", "⁴": "4", "⁵": "5", "⁶": "6", "⁷": "7", "⁸": "8", "⁹": "9", "⁻": "-", "⁺": "+" };
const WORDS: Record<string, string> = { zero: "0", half: "1/2", one: "1", two: "2", three: "3", four: "4", double: "2", twice: "2", "one-fourth": "1/4", "one-third": "1/3" };

/** Plain calculator text: superscripts, ×10^n, √, π, unicode minus. */
function plain(text: string): string {
  return text
    .replace(/[⁰¹²³⁴⁵⁶⁷⁸⁹⁻⁺]+/g, (m) => "^(" + [...m].map((c) => SUP[c]).join("") + ")")
    .replace(/[−–]/g, "-")
    .replace(/(\d)\s*[×xX*]\s*10\s*\^?\s*\(?\s*([+-]?\d+)\s*\)?/g, "$1*10^($2)")
    .replace(/(^|[^\d.])10\s*\^\s*\(?\s*([+-]?\d+)\s*\)?/g, "$110^($2)")
    .replace(/,(?=\d{3}\b)/g, "")
    .replace(/√\s*\(([^()]*)\)/g, "sqrt($1)")
    .replace(/√\s*([\d.]+)/g, "sqrt($1)")
    .replace(/π/g, "pi")
    .replace(/(\d)e([+-]?\d+)/g, "$1*10^($2)")
    .replace(/×/g, "*")
    .replace(/(\d|\))\s*(?=sqrt|pi|\()/g, "$1*")
    .replace(/(pi|\))\s*(?=\d|sqrt)/g, "$1*");
}

/** The number an option stands for, or null. "2√2 m/s" → 2.828…, "π/2 rad" → 1.5708, "1:2" → 0.5, "zero" → 0. */
export function optionValue(text: string): number | null {
  const t = text.trim().toLowerCase();
  const word = /^(zero|half|one|two|three|four|double|twice|one-fourth|one-third)\b/.exec(t);
  if (word) return evaluate(WORDS[word[1]]);
  const r = ratioParts(t);
  if (r && r.length === 2) return r[1] === 0 ? null : r[0] / r[1];
  if (r) return null;
  const s = plain(t);
  // longest leading piece made only of numbers, operators, brackets, sqrt and pi
  const m = /^[\s(]*[-+]?[\d.(sp][\d.\s+\-*/^()sqrtpi]*/.exec(s);
  if (!m) return null;
  // shorten from the end until it computes: the unit falls away ("π/2 rad" → "pi/2", "2 s" → "2", "sp3" → nothing)
  for (let expr = m[0].trim(); expr; expr = expr.slice(0, -1).trim()) {
    try {
      return evaluate(expr.replace(/\s+/g, ""));
    } catch {
      /* try a shorter piece */
    }
  }
  return null;
}

/** "9:3:3:1" or "1 : 2" → the parts; null when the option is not a ratio. */
export function ratioParts(text: string): number[] | null {
  const s = plain(text.trim());
  if (!/^[\d.\s:sqrtpi()*/^+-]+(\s*[a-z].*)?$/i.test(s) || !s.includes(":")) return null;
  const head = s.replace(/\s*[a-z][a-z\s]*$/i, "");
  const parts = head.split(":").map((p) => p.trim());
  if (parts.length < 2 || parts.some((p) => !p)) return null;
  try {
    const v = parts.map((p) => evaluate(p.replace(/\s+/g, "")));
    return v.every((x) => Number.isFinite(x) && x >= 0) ? v : null;
  } catch {
    return null;
  }
}

/** Two ratios are the same when their parts are in the same proportion (within 2%). */
export function sameRatio(a: number[], b: number[]): boolean {
  if (a.length !== b.length) return false;
  const sa = a.reduce((x, y) => x + y, 0);
  const sb = b.reduce((x, y) => x + y, 0);
  if (sa <= 0 || sb <= 0) return false;
  return a.every((x, i) => Math.abs(x / sa - b[i] / sb) <= 0.02 * Math.max(x / sa, b[i] / sb, 1e-9));
}
