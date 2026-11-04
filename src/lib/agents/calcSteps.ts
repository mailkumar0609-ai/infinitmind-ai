/**
 * Multi-step working for numerical answers, checked by code. The model writes named steps ("Rp = 6*3/(6+3)",
 * "R = Rp + 2", "I = 12/R"); code evaluates them in order with the safe calculator (no eval), so every intermediate
 * value is computed here, not copied from the model. A step may use only numbers and earlier names.
 */
import { evaluate, validName } from "./safeMath";

export const MAX_STEPS = 12;

export interface WorkStep {
  /** what this step does, in words (shown to the student) */
  text: string;
  name: string;
  expr: string;
}

export interface WorkedStep extends WorkStep {
  value: number;
}

/** Reads the model's "work" array; null when it is not a list of {text, name, expr}. */
export function parseWork(raw: unknown): WorkStep[] | null {
  if (!Array.isArray(raw) || raw.length === 0 || raw.length > MAX_STEPS) return null;
  const out: WorkStep[] = [];
  for (const r of raw) {
    if (!r || typeof r !== "object") return null;
    const o = r as Record<string, unknown>;
    const name = String(o.name ?? "").trim();
    const expr = String(o.expr ?? "").trim();
    if (!validName(name) || !expr) return null;
    out.push({ text: String(o.text ?? "").replace(/\s+/g, " ").trim().slice(0, 240), name, expr });
  }
  return out;
}

/** Evaluates the steps in order. Throws with a short message when a step is wrong or uses an unknown name. */
export function runWork(steps: WorkStep[], given: Record<string, number> = {}): { steps: WorkedStep[]; vars: Record<string, number> } {
  // given: values for the letters of a formula question (sample points, see formula.ts)
  const vars: Record<string, number> = { ...given };
  const done: WorkedStep[] = [];
  for (const s of steps) {
    const key = s.name.toLowerCase();
    if (key in vars) throw new Error(`"${s.name}" is defined twice`);
    const value = evaluate(s.expr, vars);
    vars[key] = value;
    done.push({ ...s, value });
  }
  return { steps: done, vars };
}

/** A value for showing: up to 4 significant figures, with e-notation for very large or small numbers. */
export function show(v: number): string {
  if (v === 0) return "0";
  const a = Math.abs(v);
  if (a >= 1e5 || a < 1e-3) {
    const [m, e] = v.toExponential(3).split("e");
    return `${Number(m)} × 10^${Number(e)}`;
  }
  return String(Number(v.toPrecision(4)));
}
