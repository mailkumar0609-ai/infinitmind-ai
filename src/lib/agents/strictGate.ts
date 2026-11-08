/**
 * Strict quality bar for generated questions and lessons (CLAUDE.md rule 4, founder decision 2026-10-29), on top of the
 * blind solver and checker in qualityGate.ts:
 *   1. numerical answers are recomputed by code: the writer supplies `calc`, an arithmetic expression; this file
 *      evaluates it (a small parser, never eval) and the keyed option must match it, and no other option may;
 *   2. a NEET-level comparison: a reviewer model sees the draft beside 3 real past NEET questions on the same chapter
 *      and must say it is at least as hard and on-pattern;
 *   3. a link to NCERT text (the passage it was written from).
 * Pure functions + an injected model, so every rule is unit-tested.
 */
import type { LLMProvider, LLMRequest } from "@/lib/llm";
import type { OptionLabel } from "@/lib/types";

// ── 1. safe arithmetic ─────────────────────────────────────────────────────────────────────────────────────────

const FUNCS: Record<string, (x: number) => number> = {
  sqrt: Math.sqrt,
  ln: Math.log,
  log: Math.log10,
  log10: Math.log10,
  exp: Math.exp,
  abs: Math.abs,
  sin: (d) => Math.sin((d * Math.PI) / 180),
  cos: (d) => Math.cos((d * Math.PI) / 180),
  tan: (d) => Math.tan((d * Math.PI) / 180),
};
const CONSTS: Record<string, number> = { pi: Math.PI, e: Math.E };

/** Evaluates + - * / ^ ( ), numbers (1.5, 2e-3), pi, e and the functions above (angles in degrees). Throws on anything else. */
export function evaluate(expr: string): number {
  const src = expr.replace(/×/g, "*").replace(/÷/g, "/").replace(/−/g, "-").replace(/\*\*/g, "^");
  if (src.length > 200) throw new Error("expression too long");
  let i = 0;
  const peek = () => src[i];
  const skip = () => {
    while (src[i] === " ") i++;
  };
  const expect = (c: string) => {
    skip();
    if (src[i] !== c) throw new Error(`expected ${c}`);
    i++;
  };
  function primary(): number {
    skip();
    const c = peek();
    if (c === "(") {
      i++;
      const v = sum();
      expect(")");
      return v;
    }
    if (c === "-" || c === "+") {
      i++;
      const v = power();
      return c === "-" ? -v : v;
    }
    const num = /^(\d+\.?\d*|\.\d+)(e[+-]?\d+)?/i.exec(src.slice(i));
    if (num) {
      i += num[0].length;
      return Number(num[0]);
    }
    const name = /^[a-z][a-z0-9]*/i.exec(src.slice(i));
    if (name) {
      const n = name[0].toLowerCase();
      i += name[0].length;
      if (n in CONSTS) return CONSTS[n];
      if (n in FUNCS) {
        expect("(");
        const v = sum();
        expect(")");
        return FUNCS[n](v);
      }
      throw new Error(`unknown name ${n}`);
    }
    throw new Error("unexpected input");
  }
  function power(): number {
    const base = primary();
    skip();
    if (peek() === "^") {
      i++;
      return Math.pow(base, power()); // right-associative
    }
    return base;
  }
  function product(): number {
    let v = power();
    for (;;) {
      skip();
      const c = peek();
      if (c === "*" || c === "/") {
        i++;
        const r = power();
        v = c === "*" ? v * r : v / r;
      } else return v;
    }
  }
  function sum(): number {
    let v = product();
    for (;;) {
      skip();
      const c = peek();
      if (c === "+" || c === "-") {
        i++;
        const r = product();
        v = c === "+" ? v + r : v - r;
      } else return v;
    }
  }
  const v = sum();
  skip();
  if (i !== src.length) throw new Error("unexpected input");
  if (!Number.isFinite(v)) throw new Error("not a finite number");
  return v;
}

const SUP: Record<string, string> = { "⁰": "0", "¹": "1", "²": "2", "³": "3", "⁴": "4", "⁵": "5", "⁶": "6", "⁷": "7", "⁸": "8", "⁹": "9", "⁻": "-", "⁺": "+" };

/** The first number written in an option: "4.2 × 10⁻³ J" → 0.0042, "2.5e3 m" → 2500, "−3/4" → −0.75. Null if none. */
export function optionNumber(text: string): number | null {
  const t = text.replace(/[⁰¹²³⁴⁵⁶⁷⁸⁹⁻⁺]+/g, (m) => "^" + [...m].map((c) => SUP[c]).join("")).replace(/−/g, "-").replace(/,(?=\d{3}\b)/g, "");
  const m = /(-?\d+(?:\.\d+)?)(?:\s*\/\s*(\d+(?:\.\d+)?))?(?:\s*[×x*]\s*10\s*\^\s*\(?([+-]?\d+)\)?|e([+-]?\d+))?/i.exec(t);
  if (!m) return null;
  let v = Number(m[1]);
  if (m[2]) v = v / Number(m[2]);
  const exp = m[3] ?? m[4];
  if (exp !== undefined) v = v * Math.pow(10, Number(exp));
  return Number.isFinite(v) ? v : null;
}

const close = (a: number, b: number, tol: number) => Math.abs(a - b) <= tol * Math.max(Math.abs(a), Math.abs(b), 1e-12);

/** A question is numerical when every option leads with a number (units allowed). */
export function isNumerical(options: Record<OptionLabel, string>): boolean {
  return (Object.values(options) as string[]).every((o) => /^\s*[-−+]?\s*\(?\s*\d/.test(o));
}

/**
 * Numerical check. Returns a problem, or null when the question passes (or is not numerical).
 * The keyed option must equal the evaluated calc within 2%, and no other option may.
 */
export function numericProblem(q: { options: Record<OptionLabel, string>; answer: OptionLabel; calc?: string | null }, tol = 0.02): string | null {
  if (!isNumerical(q.options)) return null;
  if (!q.calc) return "numerical question without a calculation to check";
  let v: number;
  try {
    v = evaluate(q.calc);
  } catch (e) {
    return `calculation could not be evaluated (${(e as Error).message})`;
  }
  const keyed = optionNumber(q.options[q.answer]);
  if (keyed === null) return "the keyed option has no number";
  if (!close(keyed, v, tol)) return `recomputed ${Number(v.toPrecision(4))}, but the key says ${keyed}`;
  const others = (Object.keys(q.options) as OptionLabel[]).filter((k) => k !== q.answer && optionNumber(q.options[k]) !== null && close(optionNumber(q.options[k])!, v, tol));
  if (others.length) return `option ${others.join(", ")} also matches the recomputed value`;
  return null;
}

// ── 2. NEET-level comparison ─────────────────────────────────────────────────────────────────────────────────────

export interface ExampleQuestion {
  year: number | null;
  stem: string;
  options: Record<string, string>;
}

export interface DraftForLevel {
  stem: string;
  options: Record<OptionLabel, string>;
  answer: OptionLabel;
}

export interface LevelVerdict {
  ok: boolean;
  reason: string;
}

const fmt = (q: { stem: string; options: Record<string, string> }) =>
  `${q.stem}\n${Object.entries(q.options)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([k, v]) => `(${k}) ${v}`)
    .join("\n")}`;

export function levelRequest(drafts: DraftForLevel[], examples: ExampleQuestion[]): LLMRequest {
  return {
    system: [
      "You are a senior NEET UG paper setter. Compare each DRAFT question with the REAL past NEET questions on the same chapter.",
      "For each draft decide ok = true only if ALL hold:",
      "- it is at least as demanding as the typical real question (concept depth, number of steps, distractor quality);",
      "- its format is one NEET uses (single correct, statement I/II, assertion–reason, match the list, multi-statement, numerical);",
      "- the distractors are plausible mistakes a student could make, not obviously wrong;",
      "- it is not a near-copy of a real question shown.",
      'Reply with JSON only: {"verdicts":[{"ok":true|false,"reason":"a few words"}, …]} — one per draft, in order.',
    ].join("\n"),
    messages: [
      {
        role: "user",
        content:
          `REAL past NEET questions:\n${examples.map((e, i) => `<real n="${i + 1}"${e.year ? ` year="${e.year}"` : ""}>\n${fmt(e)}\n</real>`).join("\n")}\n\n` +
          `DRAFTS:\n${drafts.map((d, i) => `<draft n="${i + 1}">\n${fmt(d)}\nKey: (${d.answer})\n</draft>`).join("\n")}`,
      },
    ],
    maxTokens: 120 + 60 * drafts.length,
    timeoutMs: 90_000,
    temperature: 0,
  };
}

export function parseLevel(text: string, n: number): (LevelVerdict | null)[] {
  try {
    const s = text.indexOf("{");
    const e = text.lastIndexOf("}");
    const raw = JSON.parse(text.slice(s, e + 1)) as { verdicts?: { ok?: unknown; reason?: unknown }[] };
    return Array.from({ length: n }, (_, i) => {
      const v = raw.verdicts?.[i];
      return v && typeof v.ok === "boolean" ? { ok: v.ok, reason: String(v.reason ?? "").slice(0, 200) } : null;
    });
  } catch {
    return Array.from({ length: n }, () => null);
  }
}

export async function checkLevel(drafts: DraftForLevel[], examples: ExampleQuestion[], llm: LLMProvider) {
  if (drafts.length === 0) return { verdicts: [] as (LevelVerdict | null)[], inputTokens: 0, outputTokens: 0 };
  if (examples.length < 3) return { verdicts: drafts.map(() => null), inputTokens: 0, outputTokens: 0 };
  const r = await llm.complete(levelRequest(drafts, examples.slice(0, 3)));
  return { verdicts: parseLevel(r.text, drafts.length), inputTokens: r.inputTokens, outputTokens: r.outputTokens };
}

// ── decision ─────────────────────────────────────────────────────────────────────────────────────────────────────

export const STRICT_GATE_VERSION = "gate-v2-strict";

/** Adds the strict reasons to the base gate's: approve only when nothing at all is wrong. */
export function strictDecision(x: { base: { reasons: string[] }; numeric: string | null; level: LevelVerdict | null; ncertLinked: boolean }) {
  const reasons = [...x.base.reasons];
  if (x.numeric) reasons.push(`numerical check: ${x.numeric}`);
  if (!x.level) reasons.push("NEET-level comparison gave no verdict (fewer than 3 real questions or no reply)");
  else if (!x.level.ok) reasons.push(`below NEET level: ${x.level.reason || "not ok"}`);
  if (!x.ncertLinked) reasons.push("not linked to an NCERT passage");
  return { approve: reasons.length === 0, reasons };
}
