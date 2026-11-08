/**
 * Generator agent — drafts original NEET-style MCQs (Physics, Chemistry or Biology) from ONE NCERT passage.
 *
 * Rules (CLAUDE.md):
 *  - Output is saved as status "draft"; it goes live only if the quality gate passes (rule 4, qualityGate.ts).
 *  - Every question carries its NCERT reference and must be answerable from the passage alone.
 *  - Original questions only: no copying past papers or coaching material (rule 6). Up to 3 official NCERT
 *    Exemplar questions from the same chapter may be shown as STYLE examples (tone, depth, distractor quality);
 *    the near-duplicate check covers them, so a copied example is dropped.
 *  - All LLM calls go through src/lib/llm.ts (rule 7). The LLM never scores students (rule 2); the
 *    "solver" call below only double-checks a draft's key for the quality gate.
 *
 * Deterministic checks a draft must pass (else it is dropped and the reason reported):
 *  - valid JSON shape; 4 distinct, non-empty options; answer A–D; no "all/none of the above";
 *  - `evidence` is copied word for word from the passage (grounding);
 *  - not a near-copy of an existing question in the chapter (word overlap).
 * Soft checks become warnings for the reviewer: the independent solver chose another option; the correct
 * option's words do not appear in the evidence.
 */
import { z } from "zod";
import { getLLM, type LLMProvider } from "@/lib/llm";
import type { OptionLabel, QuestionStyle } from "@/lib/types";
import type { SubjectGroup } from "@/config/neetPattern";

/** Subject names as they appear in the prompts. */
export const SUBJECT_NAME: Record<SubjectGroup, string> = { physics: "Physics", chemistry: "Chemistry", biology: "Biology" };

export const PROMPT_VERSION = "gen-v2";
export const MAX_STYLE_EXAMPLES = 3;
export const MAX_PER_REQUEST = 5;
export const GENERATOR_STYLES = ["direct", "statement-based", "assertion-reason"] as const;
export type GeneratorStyle = (typeof GENERATOR_STYLES)[number];
export type DifficultyLevel = "easy" | "medium" | "hard";
const DIFFICULTY_VALUE: Record<DifficultyLevel, number> = { easy: 0.3, medium: 0.5, hard: 0.75 };
const LABELS: OptionLabel[] = ["A", "B", "C", "D"];
export const NEAR_DUPLICATE = 0.6;

export interface SourcePassage {
  id: string;
  chapterName: string;
  heading: string;
  content: string;
  /** Subject of the passage (default Biology). */
  subject?: SubjectGroup;
}

export interface GenerateRequest {
  passage: SourcePassage;
  style: GeneratorStyle;
  difficulty: DifficultyLevel;
  count: number;
  /** Stems of existing questions in the same chapter (past papers + drafts), to avoid repeats. */
  existingStems: string[];
  /** Official NCERT Exemplar questions of the same chapter, shown for style only (see pickStyleExamples). */
  styleExamples?: StyleExample[];
  /** Recent real NEET questions of the same chapter (official NTA papers): the LEVEL to match, never to copy. */
  levelExamples?: { year: number | null; stem: string; options: Record<string, string> }[];
}

export interface StyleExample {
  id: string;
  stem: string;
  style: string;
  options: Record<OptionLabel, string>;
  answer: OptionLabel;
}

/**
 * Up to MAX_STYLE_EXAMPLES examples for one request: same style first (a statement-based request also accepts
 * multi-statement examples), then any other; the starting point rotates with the passage so different passages
 * see different examples.
 */
export function pickStyleExamples(pool: StyleExample[], style: GeneratorStyle, passageId: string): StyleExample[] {
  if (pool.length === 0) return [];
  const fits = (e: StyleExample) => e.style === style || (style === "statement-based" && e.style === "multi-statement");
  let h = 0;
  for (const c of passageId) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  const sorted = [...pool].sort((a, b) => a.id.localeCompare(b.id));
  const rotated = sorted.map((_, i) => sorted[(i + h) % sorted.length]);
  return [...rotated.filter(fits), ...rotated.filter((e) => !fits(e))].slice(0, MAX_STYLE_EXAMPLES);
}

export interface DraftQuestion {
  stem: string;
  options: Record<OptionLabel, string>;
  answer: OptionLabel;
  evidence: string;
  explanation: string;
  /** numerical questions: an arithmetic expression for the keyed value, recomputed by strictGate.ts */
  calc: string | null;
  style: QuestionStyle;
  difficulty: number;
  warnings: string[];
  solverAnswer: OptionLabel | null;
}

export interface GenerateResult {
  drafts: DraftQuestion[];
  rejected: { stem: string; reason: string }[];
  model: string;
  inputTokens: number;
  outputTokens: number;
}

// ── pure helpers ────────────────────────────────────────────────────────────

/** Lower-case, unify quotes/dashes/spaces, drop punctuation at word edges: for "copied word for word" checks. */
export function normalizeText(s: string): string {
  return s
    .toLowerCase()
    .replace(/[‘’`´]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[–—−]/g, "-")
    .replace(/[^a-z0-9'"%\-+./ ]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function evidenceInPassage(evidence: string, passage: string): boolean {
  const e = normalizeText(evidence).replace(/[ .]+$/, "");
  return e.length >= 20 && normalizeText(passage).includes(e);
}

const STOP = new Set(
  "the a an of and or to in on for is are was were be by with as at from that this which these those it its their than then into following given below choose correct statement statements option options".split(
    " ",
  ),
);
export function contentWords(s: string): Set<string> {
  return new Set(normalizeText(s).split(/[^a-z0-9]+/).filter((w) => w.length > 2 && !STOP.has(w)));
}

/** Share of the smaller word set found in the other (0–1). */
export function overlap(a: string, b: string): number {
  const A = contentWords(a);
  const B = contentWords(b);
  if (A.size === 0 || B.size === 0) return 0;
  let n = 0;
  for (const w of A) if (B.has(w)) n++;
  return n / Math.min(A.size, B.size);
}

/** True when the texts share a content word, comparing the first 6 letters ("mitochondrion" ~ "mitochondria"). */
export function sharesWord(a: string, b: string): boolean {
  const B = new Set([...contentWords(b)].map((w) => w.slice(0, 6)));
  return [...contentWords(a)].some((w) => B.has(w.slice(0, 6)));
}

const draftSchema = z.object({
  stem: z.string().trim().min(15).max(900),
  options: z.object({
    A: z.string().trim().min(1).max(300),
    B: z.string().trim().min(1).max(300),
    C: z.string().trim().min(1).max(300),
    D: z.string().trim().min(1).max(300),
  }),
  answer: z.enum(["A", "B", "C", "D"]),
  evidence: z.string().trim().min(20).max(1200),
  explanation: z.string().trim().min(10).max(1200),
  calc: z.string().trim().max(200).optional().nullable(),
});
type RawDraft = z.infer<typeof draftSchema>;

/** First JSON object in a model reply (models sometimes add text or ``` fences around it). */
export function extractJson(text: string): unknown {
  // the whole reply first (JSON mode, or a reply in a ```json fence); a bare list becomes { questions: [...] }
  const whole = text.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
  try {
    const v = JSON.parse(whole);
    return Array.isArray(v) ? { questions: v } : v;
  } catch {
    // fall through: an object somewhere inside other text
  }
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start < 0 || end <= start) throw new Error(`no JSON object in the reply: ${text.replace(/\s+/g, " ").slice(0, 120)}`);
  const body = text.slice(start, end + 1);
  try {
    return JSON.parse(body);
  } catch (e) {
    // formula text often has a lone backslash (\alpha, \Delta) or a raw line break inside a string, which JSON forbids;
    // repair only those two syntax slips (the words are untouched), then parse again
    try {
      return JSON.parse(repairJsonStrings(body));
    } catch {
      throw e;
    }
  }
}

/** Escape lone backslashes and raw control characters inside JSON strings. Changes syntax only, never the words. */
export function repairJsonStrings(s: string): string {
  let out = "";
  let inStr = false;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (!inStr) {
      if (c === '"') inStr = true;
      out += c;
    } else if (c === "\\") {
      const n = s[i + 1];
      if (n !== undefined && '"\\/bfnrt'.includes(n)) (out += c + n), i++;
      else if (n === "u" && /^[0-9a-fA-F]{4}$/.test(s.slice(i + 2, i + 6))) (out += c + n), i++;
      else out += "\\\\";
    } else if (c === '"') {
      inStr = false;
      out += c;
    } else if (c === "\n") out += "\\n";
    else if (c === "\r") out += "\\r";
    else if (c === "\t") out += "\\t";
    else out += c;
  }
  return out;
}

const BANNED_OPTION = /\b(all|none) of (the )?(above|these)\b/i;

/** Hard checks. Returns the reason the draft must be dropped, or null. */
export function rejectReason(d: RawDraft, passage: string, existingStems: string[], accepted: string[]): string | null {
  const opts = LABELS.map((l) => normalizeText(d.options[l]));
  if (new Set(opts).size < 4) return "two options are the same";
  if (LABELS.some((l) => BANNED_OPTION.test(d.options[l]))) return 'uses "all/none of the above"';
  if (!evidenceInPassage(d.evidence, passage)) return "evidence is not copied from the NCERT passage";
  const dup = [...existingStems, ...accepted].find((s) => overlap(d.stem, s) >= NEAR_DUPLICATE && overlap(s, d.stem) >= NEAR_DUPLICATE);
  if (dup) return "too close to an existing question";
  return null;
}

export function buildPrompt(req: GenerateRequest): { system: string; user: string } {
  const styleRule: Record<GeneratorStyle, string> = {
    direct: "A direct question or an incomplete statement with four options.",
    "statement-based":
      'Two to four numbered statements (I, II, …) followed by "Choose the correct answer from the options given below:" and four options naming which statements are correct.',
    "assertion-reason":
      'NEET format: "Given below are two statements: one is labelled as Assertion (A) and the other is labelled as Reason (R)." Options must be the four standard A/R combinations.',
  };
  const system = [
    `You write ORIGINAL multiple-choice questions for NEET UG ${SUBJECT_NAME[req.passage.subject ?? "biology"]}, strictly from the NCERT passage you are given.`,
    "Rules:",
    "- Every question must be answerable from the passage alone. Do not use facts that are not in the passage.",
    "- Exactly four options A–D, exactly one correct. Distractors must be plausible and drawn from the same topic.",
    '- Never use "all of the above" or "none of the above".',
    "- Do not copy past NEET/AIPMT questions or coaching material; write new questions.",
    "- `evidence`: copy, word for word, the sentence(s) from the passage that prove the answer.",
    "- `explanation`: 1–3 sentences a student can learn from, in simple English.",
    "- Reply with JSON only, no other text.",
  ].join("\n");
  const avoid = req.existingStems.slice(0, 15).map((s) => `- ${s.slice(0, 160)}`).join("\n");
  const examples = (req.styleExamples ?? [])
    .slice(0, MAX_STYLE_EXAMPLES)
    .map((e, i) => `Example ${i + 1}. ${e.stem}\n${LABELS.map((l) => `(${l}) ${e.options[l]}`).join("\n")}\nAnswer: ${e.answer}`)
    .join("\n\n");
  const user = [
    `NCERT ${SUBJECT_NAME[req.passage.subject ?? "biology"]}, ${req.passage.chapterName}, section ${req.passage.heading}:`,
    "<passage>",
    req.passage.content,
    "</passage>",
    "",
    `Write ${req.count} question(s). Style: ${styleRule[req.style]} Difficulty: ${req.difficulty}.`,
    avoid ? `Do not repeat these existing questions:\n${avoid}` : "",
    examples
      ? "Official NCERT Exemplar questions from this chapter, for STYLE ONLY (tone, depth, how distractors are built). " +
        "Do not copy, reword or reuse them or their facts unless the passage states them:\n<style_examples>\n" +
        examples +
        "\n</style_examples>"
      : "",
    (req.levelExamples ?? []).length
      ? "Real NEET questions from this chapter (official papers), for LEVEL ONLY: your questions must be at least this hard — " +
        "same depth of reasoning, same kind of numbers and traps. Never copy, reword or reuse them:\n<level_examples>\n" +
        (req.levelExamples ?? [])
          .slice(0, 3)
          .map((e, i) => `NEET ${e.year ?? ""} (${i + 1}). ${e.stem.slice(0, 600)}\n${LABELS.map((l) => `(${l}) ${e.options[l] ?? ""}`).join("\n")}`)
          .join("\n\n") +
        "\n</level_examples>"
      : "",
    req.passage.subject === "physics" || req.passage.subject === "chemistry"
      ? "This is NEET Physics/Chemistry. Make at least two of every three questions NUMERICAL (every option a number with its unit, " +
        "with \"calc\"): two or more steps, values that need a formula from the passage plus a conversion or a second relation, and " +
        "distractors that are the results of common slips (a missed factor of 2, a wrong power of ten, the reciprocal). Any non-numerical " +
        "question must combine two ideas from the passage. A one-line recall or definition question is below NEET level and will be rejected."
      : "",
    "",
    "- Numerical question (every option a number): add \"calc\", one arithmetic expression for the correct option's value " +
      "(numbers, + - * / ^, parentheses, sqrt, ln, log10, exp, sin/cos/tan in degrees, pi); code recomputes it. Omit calc otherwise.",
    'JSON shape: {"questions":[{"stem":"…","options":{"A":"…","B":"…","C":"…","D":"…"},"answer":"A","evidence":"…","explanation":"…","calc":"… (numerical only)"}]}',
  ]
    .filter((x) => x !== "")
    .join("\n");
  return { system, user };
}

function solverPrompt(passage: SourcePassage, drafts: RawDraft[]): { system: string; user: string } {
  return {
    system: "You are checking multiple-choice questions against an NCERT passage. Answer each from the passage only. Reply with JSON only.",
    user: [
      "<passage>",
      passage.content,
      "</passage>",
      "",
      ...drafts.map((d, i) => `Q${i + 1}. ${d.stem}\n${LABELS.map((l) => `(${l}) ${d.options[l]}`).join("\n")}`),
      "",
      'JSON shape: {"answers":["A", …]} — one letter per question, in order.',
    ].join("\n"),
  };
}

// ── the agent ───────────────────────────────────────────────────────────────

export async function generateQuestions(req: GenerateRequest, llm: LLMProvider = getLLM()): Promise<GenerateResult> {
  const count = Math.max(1, Math.min(MAX_PER_REQUEST, Math.floor(req.count)));
  const { system, user } = buildPrompt({ ...req, count });
  const reply = await llm.complete({ system, messages: [{ role: "user", content: user }], maxTokens: 3000 * count + 2000, temperature: 0.7, json: true });
  let inputTokens = reply.inputTokens;
  let outputTokens = reply.outputTokens;

  const rejected: GenerateResult["rejected"] = [];
  let raw: unknown[] = [];
  try {
    const parsed = extractJson(reply.text) as { questions?: unknown };
    raw = Array.isArray(parsed.questions) ? parsed.questions : [];
  } catch (e) {
    // what came back, briefly, so a systematic problem (cut off, wrong shape, escaping) is visible in the run summary
    const t = reply.text;
    rejected.push({ stem: "", reason: `the model's reply was not valid JSON (${(e as Error).message.slice(0, 60)}; ${t.length} chars; starts ${JSON.stringify(t.slice(0, 50))}; ends ${JSON.stringify(t.slice(-40))})` });
  }

  const ok: RawDraft[] = [];
  for (const r of raw.slice(0, count)) {
    const p = draftSchema.safeParse(r);
    if (!p.success) {
      rejected.push({ stem: String((r as { stem?: unknown })?.stem ?? "").slice(0, 200), reason: "missing or malformed fields" });
      continue;
    }
    const reason = rejectReason(p.data, req.passage.content, [...req.existingStems, ...(req.styleExamples ?? []).map((e) => e.stem)], ok.map((d) => d.stem));
    if (reason) rejected.push({ stem: p.data.stem.slice(0, 200), reason });
    else ok.push(p.data);
  }

  // Independent key check for the reviewer (never decides on its own).
  let solver: (OptionLabel | null)[] = ok.map(() => null);
  if (ok.length > 0) {
    try {
      const s = solverPrompt(req.passage, ok);
      const check = await llm.complete({ system: s.system, messages: [{ role: "user", content: s.user }], maxTokens: 200, temperature: 0 });
      inputTokens += check.inputTokens;
      outputTokens += check.outputTokens;
      const answers = (extractJson(check.text) as { answers?: unknown }).answers;
      if (Array.isArray(answers)) solver = ok.map((_, i) => (LABELS.includes(answers[i] as OptionLabel) ? (answers[i] as OptionLabel) : null));
    } catch {
      // The check is advisory; drafts still go to the reviewer, flagged below.
    }
  }

  const drafts: DraftQuestion[] = ok.map((d, i) => {
    const warnings: string[] = [];
    if (solver[i] === null) warnings.push("Independent check did not answer this question.");
    else if (solver[i] !== d.answer) warnings.push(`Independent check chose ${solver[i]}, not ${d.answer}.`);
    // a numerical's answer ("0.8 N") is never written in NCERT: its value is recomputed by code instead (strictGate)
    if (req.style === "direct" && !d.calc && !sharesWord(d.options[d.answer], d.evidence)) {
      warnings.push("The correct option's words do not appear in the evidence.");
    }
    return {
      stem: d.stem,
      options: d.options,
      answer: d.answer,
      evidence: d.evidence,
      explanation: d.explanation,
      calc: d.calc ?? null,
      style: req.style,
      difficulty: DIFFICULTY_VALUE[req.difficulty],
      warnings,
      solverAnswer: solver[i],
    };
  });

  return { drafts, rejected, model: reply.model, inputTokens, outputTokens };
}
