/**
 * Numerical-value answers (JEE Main Section B). Deterministic, no LLM.
 *
 * Official key text (questions.answer_numeric): accepted values separated by '|' ("5" or "5|6"),
 * or an inclusive range "low..high" ("2.4..2.6").
 * Student input: a plain decimal number as typed in the NTA virtual keypad ("5", "-3", "0.25", ".5", "05").
 */

export type NumericKey = { kind: "values"; values: number[] } | { kind: "range"; low: number; high: number };

const NUM = String.raw`[+-]?(?:\d+(?:\.\d*)?|\.\d+)`;
const NUMBER_RE = new RegExp(`^${NUM}$`);
const EPS = 1e-9;

/** Parse the official key text; null when missing or malformed (then the question is not graded). */
export function parseNumericKey(text: string | null | undefined): NumericKey | null {
  if (!text) return null;
  const t = text.trim();
  const range = t.split("..");
  if (range.length === 2) {
    const [low, high] = range.map(parseStudentNumber);
    if (low === null || high === null || low > high) return null;
    return { kind: "range", low, high };
  }
  const values = t.split("|").map(parseStudentNumber);
  if (values.length === 0 || values.some((v) => v === null)) return null;
  return { kind: "values", values: values as number[] };
}

/** The number a student typed, or null when blank or not a number. */
export function parseStudentNumber(input: string | null | undefined): number | null {
  if (input === null || input === undefined) return null;
  const t = input.trim();
  if (!NUMBER_RE.test(t)) return null;
  const n = Number(t);
  return Number.isFinite(n) ? n : null;
}

/** True when the typed answer matches the key. A blank or non-numeric answer never matches. */
export function acceptsNumeric(key: NumericKey, input: string | null | undefined): boolean {
  const n = parseStudentNumber(input);
  if (n === null) return false;
  if (key.kind === "range") return n >= key.low - EPS && n <= key.high + EPS;
  return key.values.some((v) => Math.abs(v - n) <= EPS * Math.max(1, Math.abs(v)));
}

/** Short human text for the key, e.g. "5", "5 or 6", "2.4 to 2.6". */
export function numericKeyText(key: NumericKey): string {
  return key.kind === "range" ? `${key.low} to ${key.high}` : key.values.join(" or ");
}
