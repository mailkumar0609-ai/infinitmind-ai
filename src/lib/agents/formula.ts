/**
 * Options that are FORMULAS in letters from the question, e.g. "(sin θ / (2 + 3 sin θ))^1/2" or "sqrt(2gl)". A formula
 * cannot be checked as one number, so CODE checks it the way a teacher would by substitution: the solver writes its
 * working with the letters as names (theta, g, l …), and code evaluates that working and every option at several sample
 * values of the letters. The answer is shown only when exactly one option equals the solver's result at EVERY sample.
 * A result that still depends on a letter the options do not have (g did not cancel) matches nothing → not shown.
 */
import { runWork, type WorkStep } from "./calcSteps";
import { evaluate } from "./safeMath";
import { optionValue } from "./optionValue";
import { latexToPlain } from "./symbolic";

const FUNCS = new Set(["sqrt", "abs", "exp", "ln", "log10", "sin", "cos", "tan", "deg", "pi", "e"]);
const ANGLES = new Set(["theta", "alpha", "beta", "phi", "gamma"]);
const GREEK_NAMES = new Set(["theta", "alpha", "beta", "phi", "gamma", "omega", "lambda", "mu", "rho"]);
const GREEK: Record<string, string> = { θ: "theta", α: "alpha", β: "beta", φ: "phi", ϕ: "phi", γ: "gamma", π: "pi", ω: "omega", λ: "lambda", μ: "mu", ρ: "rho" };

const SUPERSCRIPT: Record<string, string> = { "⁰": "0", "¹": "1", "²": "2", "³": "3", "⁴": "4", "⁵": "5", "⁶": "6", "⁷": "7", "⁸": "8", "⁹": "9", "⁻": "-", "⁺": "+" };
const VULGAR: Record<string, string> = { "½": "(1/2)", "¼": "(1/4)", "¾": "(3/4)", "⅓": "(1/3)", "⅔": "(2/3)" };
/** Names a run of letters can be on its own; any other run of 2-4 letters is glued symbols (kq = k·q, GMm = G·M·m). */
const KNOWN_RUNS = new Set([...FUNCS, ...GREEK_NAMES]);

/** Student/LaTeX-style maths → safe-calculator syntax: θ→theta, ^1/2→^(1/2), "3 sin θ"→3*sin(theta), √x→sqrt(x), kq²/r→k*q^(2)/r. */
/** \frac{a}{b} → ((a))/((b)) with brackets always, so "\frac{kq^2}{2r}" is kq²/(2r), never (kq²/2)·r. */
function fracToBrackets(text: string): string {
  let t = text;
  for (let i = 0; i < 5 && /\\[dt]?frac\s*\{/.test(t); i++) t = t.replace(/\\[dt]?frac\s*\{([^{}]*)\}\s*\{([^{}]*)\}/g, "(($1))/(($2))");
  return t;
}

export function normaliseFormula(text: string): string {
  let s = latexToPlain(fracToBrackets(text)).replace(/\\(theta|alpha|beta|phi|gamma|omega|lambda|mu|rho)\b/g, " $1 ").replace(/\\/g, "");
  s = s.replace(/[⁰¹²³⁴⁵⁶⁷⁸⁹⁻⁺]+/g, (m) => "^(" + [...m].map((c) => SUPERSCRIPT[c]).join("") + ")").replace(/[½¼¾⅓⅔]/g, (c) => VULGAR[c]);
  s = s.replace(/[θαβφϕγπωλμρ]/g, (c) => ` ${GREEK[c]} `).replace(/[−–]/g, "-").replace(/[·×]/g, "*").replace(/÷/g, "/");
  s = s.replace(/√\s*\(/g, "sqrt(").replace(/√\s*([a-z0-9_.]+)/gi, "sqrt($1)");
  s = s.replace(/\^\s*\(?\s*(-?\d+)\s*\/\s*(\d+)\s*\)?/g, "^($1/$2)"); // x^1/2 means the square root
  s = s.replace(/\b(sin|cos|tan|sqrt|ln|exp)\s+([a-z][a-z0-9_]*|\d+(?:\.\d+)?)/gi, "$1($2)"); // sin theta → sin(theta)
  s = s.replace(/\s+/g, " ").trim();
  // implicit multiplication: 3 sin(x), 2(x), )(, ) x, x (y), g l
  s = s.replace(/(?<![a-z0-9_.])(\d+(?:\.\d+)?)\s*(?=[a-df-z(]|e(?![+-]?\d))/gi, "$1*");
  s = s.replace(/\)\s*(?=[a-z(])/gi, ")*");
  s = s.replace(/\b([a-z][a-z0-9_]*)\s*\(/gi, (m, id: string) => (FUNCS.has(id.toLowerCase()) ? `${id}(` : `${id}*(`));
  s = s.replace(/([a-z0-9_])\s+(?=[a-z(])/gi, "$1*");
  // glued symbols: kq → k*q, GMm → G*M*m (names such as sqrt, theta, v0 and e8 stay whole)
  s = s.replace(/(?<![a-z0-9_.])[a-z]{2,4}(?![a-z0-9_(])/gi, (run) => (KNOWN_RUNS.has(run.toLowerCase()) ? run : [...run].join("*")));
  return s.replace(/\s+/g, "");
}

/** True when the option text holds a word (4+ letters that are not a function or Greek name): "only", "Both" … never algebra. */
function hasWord(text: string): boolean {
  const t = latexToPlain(text).replace(/[θαβφϕγπωλμρ]/g, " x ");
  return (t.match(/[a-z]{4,}/gi) ?? []).some((w) => !KNOWN_RUNS.has(w.toLowerCase()));
}

/**
 * Typed division followed by glued symbols, "kq²/2r" or "mv/rs": it could mean (kq²/2)·r or kq²/(2r), and guessing
 * could confirm a wrong option. Such options are refused (the question stays "could not verify"). A space ("1/2 mv²")
 * or brackets ("kq²/(2r)", \frac) make the meaning clear.
 */
export function ambiguousDivision(text: string): boolean {
  const t = latexToPlain(fracToBrackets(text));
  if (/\/\s*\d+(?:\.\d+)?(?=[a-z(])/i.test(t) && !/\/\s*\d+(?:\.\d+)?e[+-]?\d/i.test(t)) return true; // /2r
  return [...t.matchAll(/\/\s*([a-z]{2,4})(?![a-z0-9_(])/gi)].some((m) => !KNOWN_RUNS.has(m[1].toLowerCase())); // /rs
}

/** Math cues in the raw option: a power, fraction, root, bracket or operator (a lone "kq" or "A and B" has none). */
const hasCue = (text: string) => /[\/^()√⁰¹²³⁴⁵⁶⁷⁸⁹½¼¾+\-−×·*÷]|\\frac|\\sqrt/.test(text);

/** Letters used as variables in an expression (not functions, constants or the given step names). */
export function freeNames(expr: string, known: Set<string> = new Set()): string[] {
  const ids = (expr.match(/[a-z][a-z0-9_]*/gi) ?? []).map((x) => x.toLowerCase());
  return [...new Set(ids.filter((x) => !FUNCS.has(x) && !known.has(x) && !/^e\d/.test(x)))];
}

export interface FormulaOptions {
  vars: string[];
  /** Letters used in both cases (G and g, M and m): the capital is renamed `<letter>_cap` so the two stay different. */
  capLetters: string[];
  /** option label → normalised expression */
  exprs: Record<string, string>;
}

/**
 * Options that are formulas in at least one letter, all of them computable. Every letter must look like a variable
 * (g, l, v0, q1, theta …, not a word like "and") and appear in the question, so units ("9 J") and word options never count.
 */
export function formulaOptions(options: { label: string; text: string }[], question: string): FormulaOptions | null {
  if (options.length < 2) return null;
  if (options.every((o) => optionValue(o.text) !== null)) return null; // "2 m/s", "9 J": numbers with units, not formulas
  if (options.some((o) => hasWord(o.text) || ambiguousDivision(o.text)) || !options.some((o) => hasCue(o.text))) return null;
  const norm: Record<string, string> = {};
  for (const o of options) norm[o.label] = normaliseFormula(o.text);
  // a letter used in both cases (G and g) must stay two variables: rename the capitals
  const singles = new Set(Object.values(norm).flatMap((e) => e.match(/(?<![A-Za-z0-9_])[A-Za-z](?![A-Za-z0-9_])/g) ?? []));
  const capLetters = [...singles].filter((c) => c === c.toUpperCase() && singles.has(c.toLowerCase())).map((c) => c.toLowerCase());
  const exprs: Record<string, string> = {};
  const vars = new Set<string>();
  for (const o of options) {
    const e = renameCaps(norm[o.label], capLetters);
    if (!/^[a-z0-9_.+\-*/^()]+$/i.test(e)) return null;
    if (!/[+\-*/^]|\b(sqrt|sin|cos|tan|ln|exp|log10)\b/i.test(e)) return null; // "O2", "CO2" are names, not formulas
    exprs[o.label] = e;
    freeNames(e).forEach((v) => vars.add(v));
  }
  if (vars.size === 0 || vars.size > 6) return null;
  const q = ` ${normaliseFormula(question).toLowerCase().replace(/[^a-z0-9_]+/g, " ")} `;
  const questionWords = ` ${question.toLowerCase().replace(/[^a-z0-9_]+/g, " ")} `;
  for (const v of vars) {
    const base = v.replace(/_cap$/, "");
    if (!(GREEK_NAMES.has(base) || /^[a-z]{1,2}\d{0,2}$/.test(base)) || !(q.includes(` ${base} `) || questionWords.includes(` ${base} `) || base === "g")) return null; // g (gravity) is often not written in the question
  }
  const point = samplePoints([...vars])[0];
  for (const e of Object.values(exprs)) {
    try {
      evaluate(e, point);
    } catch {
      return null;
    }
  }
  return { vars: [...vars], capLetters, exprs };
}

/** Capital single letters listed in `caps` (lower case) become `<letter>_cap`: G → g_cap while g stays g. */
export function renameCaps(expr: string, caps: string[]): string {
  if (caps.length === 0) return expr;
  return expr.replace(/(?<![A-Za-z0-9_])([A-Z])(?![A-Za-z0-9_])/g, (m, c: string) => (caps.includes(c.toLowerCase()) ? `${c.toLowerCase()}_cap` : m));
}

/** Fixed, varied sample values: angles 0.2–1.3 rad, everything else 0.6–3.4. Deterministic so a result can be replayed. */
export function samplePoints(names: string[], n = 4): Record<string, number>[] {
  const out: Record<string, number>[] = [];
  for (let k = 0; k < n; k++) {
    const p: Record<string, number> = {};
    names.forEach((v, i) => {
      const f = ((k * 7 + i * 3 + 1) * 0.6180339887) % 1; // golden-ratio spread, different for each name and point
      p[v] = ANGLES.has(v) ? 0.2 + 1.1 * f : 0.6 + 2.8 * f;
    });
    out.push(p);
  }
  return out;
}

/** The one option equal to the working's last value at every sample point, or null. Throws when the working cannot run. */
export function matchFormula(rawWork: WorkStep[], f: FormulaOptions): string | null {
  const work = rawWork.map((w) => ({ ...w, expr: renameCaps(w.expr, f.capLetters) }));
  const stepNames = new Set(work.map((w) => w.name.toLowerCase()));
  const names = [...new Set([...f.vars, ...work.flatMap((w) => freeNames(w.expr, stepNames))])];
  const points = samplePoints(names);
  const results = points.map((p) => runWork(work, p).steps.at(-1)!.value);
  const hits = Object.entries(f.exprs).filter(([, e]) =>
    points.every((p, i) => {
      const v = evaluate(e, p);
      return Number.isFinite(results[i]) && Math.abs(v - results[i]) <= 1e-6 * Math.max(1, Math.abs(v), Math.abs(results[i]));
    }),
  );
  return hits.length === 1 ? hits[0][0] : null;
}
