/**
 * Misconception detection for a wrong answer (deterministic, no LLM). It looks at the option the student chose and the
 * correct option and names the likely slip: a flipped sign, a power-of-ten or unit slip, a factor of 2, an inverted
 * value, a missed π, a square, or a trap in how the question is worded (NOT / combination). Same inputs, same result.
 * Only a hint ("likely"): the report words it that way.
 */
import { trapTags } from "@/lib/questionTags";

export type Misconception = "sign" | "powerOfTen" | "factorTwo" | "reciprocal" | "pi" | "square" | "notTrap" | "combinationTrap";
export const MISCONCEPTIONS: Misconception[] = ["sign", "powerOfTen", "factorTwo", "reciprocal", "pi", "square", "notTrap", "combinationTrap"];

const SUPER: Record<string, string> = { "⁰": "0", "¹": "1", "²": "2", "³": "3", "⁴": "4", "⁵": "5", "⁶": "6", "⁷": "7", "⁸": "8", "⁹": "9", "⁻": "-", "−": "-" };
const normalise = (s: string) => s.replace(/[⁰¹²³⁴⁵⁶⁷⁸⁹⁻−]/g, (c) => (SUPER[c] === "-" ? "-" : SUPER[c])).replace(/\s+/g, " ");

/** The first plain number in an option ("-3.2 m/s", "3 × 10^8 m/s", "2.5e-3"), or null. Fractions like 1/2 are read as numbers. */
export function optionNumber(text: string): number | null {
  const s = normalise(text);
  const m = s.match(/(-?\d+(?:\.\d+)?)\s*(?:\/\s*(\d+(?:\.\d+)?))?\s*(?:(?:[×x*]|\bx\b)\s*10\s*\^?\s*(-?\d+)|e\s*(-?\d+))?/i);
  if (!m) return null;
  let v = Number(m[1]);
  if (m[2]) {
    const d = Number(m[2]);
    if (d === 0) return null;
    v /= d;
  }
  const exp = m[3] ?? m[4];
  if (exp !== undefined) v *= 10 ** Number(exp);
  return Number.isFinite(v) ? v : null;
}

const close = (a: number, b: number, tol = 0.012) => Math.abs(a - b) <= tol * Math.max(Math.abs(a), Math.abs(b));

/** How two different numeric answers relate, or null. */
export function numericSlip(chosen: number, correct: number): Misconception | null {
  if (chosen === 0 || correct === 0 || close(chosen, correct)) return null;
  if (close(chosen, -correct)) return "sign";
  const ratio = chosen / correct;
  if (ratio > 0) {
    const k = Math.log10(ratio);
    if (Math.abs(k) >= 0.99 && close(10 ** Math.round(k), ratio)) return "powerOfTen";
    if (close(ratio, 2) || close(ratio, 0.5)) return "factorTwo";
    if (close(ratio, Math.PI) || close(ratio, 1 / Math.PI) || close(ratio, 2 * Math.PI) || close(ratio, 1 / (2 * Math.PI))) return "pi";
    if (close(chosen * correct, 1)) return "reciprocal";
    if (close(chosen, correct * correct) || close(correct, chosen * chosen)) return "square";
  }
  return null;
}

export function detectMisconception(input: { stem: string; chosenText: string; answerText: string }): Misconception | null {
  const a = optionNumber(input.chosenText);
  const b = optionNumber(input.answerText);
  if (a !== null && b !== null) {
    const slip = numericSlip(a, b);
    if (slip) return slip;
  }
  const tags = trapTags(input.stem);
  if (tags.includes("negative")) return "notTrap";
  if (tags.includes("combination")) return "combinationTrap";
  return null;
}
