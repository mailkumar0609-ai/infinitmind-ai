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

const FUNCS = new Set(["sqrt", "abs", "exp", "ln", "log10", "sin", "cos", "tan", "deg", "pi", "e"]);
const ANGLES = new Set(["theta", "alpha", "beta", "phi", "gamma"]);
const GREEK_NAMES = new Set(["theta", "alpha", "beta", "phi", "gamma", "omega", "lambda", "mu", "rho"]);
const GREEK: Record<string, string> = { θ: "theta", α: "alpha", β: "beta", φ: "phi", ϕ: "phi", γ: "gamma", π: "pi", ω: "omega", λ: "lambda", μ: "mu", ρ: "rho" };

/** Student/LaTeX-style maths → safe-calculator syntax: θ→theta, ^1/2→^(1/2), "3 sin θ"→3*sin(theta), √x→sqrt(x). */
export function normaliseFormula(text: string): string {
  let s = text.replace(/[θαβφϕγπωλμρ]/g, (c) => ` ${GREEK[c]} `).replace(/[−–]/g, "-").replace(/[·×]/g, "*").replace(/÷/g, "/");
  s = s.replace(/√\s*\(/g, "sqrt(").replace(/√\s*([a-z0-9_.]+)/gi, "sqrt($1)");
  s = s.replace(/\^\s*\(?\s*(-?\d+)\s*\/\s*(\d+)\s*\)?/g, "^($1/$2)"); // x^1/2 means the square root
  s = s.replace(/\b(sin|cos|tan|sqrt|ln|exp)\s+([a-z][a-z0-9_]*|\d+(?:\.\d+)?)/gi, "$1($2)"); // sin theta → sin(theta)
  s = s.replace(/\s+/g, " ").trim();
  // implicit multiplication: 3 sin(x), 2(x), )(, ) x, x (y), g l
  s = s.replace(/(?<![a-z0-9_.])(\d+(?:\.\d+)?)\s*(?=[a-df-z(]|e(?![+-]?\d))/gi, "$1*");
  s = s.replace(/\)\s*(?=[a-z(])/gi, ")*");
  s = s.replace(/\b([a-z][a-z0-9_]*)\s*\(/gi, (m, id: string) => (FUNCS.has(id.toLowerCase()) ? `${id}(` : `${id}*(`));
  s = s.replace(/([a-z0-9_])\s+(?=[a-z(])/gi, "$1*");
  return s.replace(/\s+/g, "");
}

/** Letters used as variables in an expression (not functions, constants or the given step names). */
export function freeNames(expr: string, known: Set<string> = new Set()): string[] {
  const ids = (expr.match(/[a-z][a-z0-9_]*/gi) ?? []).map((x) => x.toLowerCase());
  return [...new Set(ids.filter((x) => !FUNCS.has(x) && !known.has(x) && !/^e\d/.test(x)))];
}

export interface FormulaOptions {
  vars: string[];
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
  const exprs: Record<string, string> = {};
  const vars = new Set<string>();
  for (const o of options) {
    const e = normaliseFormula(o.text);
    if (!/^[a-z0-9_.+\-*/^()]+$/i.test(e)) return null;
    if (!/[+\-*/^]|\b(sqrt|sin|cos|tan|ln|exp|log10)\b/i.test(e)) return null; // "O2", "CO2" are names, not formulas
    exprs[o.label] = e;
    freeNames(e).forEach((v) => vars.add(v));
  }
  if (vars.size === 0 || vars.size > 6) return null;
  const q = ` ${normaliseFormula(question).toLowerCase().replace(/[^a-z0-9_]+/g, " ")} `;
  for (const v of vars) {
    if (!(GREEK_NAMES.has(v) || /^[a-z]{1,2}\d{0,2}$/.test(v)) || !(q.includes(` ${v} `) || v === "g")) return null; // g (gravity) is often not written in the question
  }
  const point = samplePoints([...vars])[0];
  for (const e of Object.values(exprs)) {
    try {
      evaluate(e, point);
    } catch {
      return null;
    }
  }
  return { vars: [...vars], exprs };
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
export function matchFormula(work: WorkStep[], f: FormulaOptions): string | null {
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
