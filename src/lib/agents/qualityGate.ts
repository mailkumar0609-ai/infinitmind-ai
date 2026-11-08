/**
 * Quality gate agent — decides AUTOMATICALLY whether generated content may reach students, and when it must be
 * taken back (CLAUDE.md rule 4, founder decision 2026-10-22: no human reviewer).
 *
 * Generated question → approved only if ALL pass:
 *  1. the generator's hard checks (shape, 4 distinct options, evidence copied from the NCERT passage, not a repeat);
 *  2. no soft warnings (e.g. the correct option's words are missing from the evidence);
 *  3. a blind solver, which never sees the key, picks the same option as the key;
 *  4. a separate strict checker, which sees the key, confirms exactly one option is right from the passage alone.
 * Line card → approved only if it passes the structural rules below AND a checker call (or an offline review).
 * Withdrawn later when 2 different students report it, or (questions) when answer statistics look wrong.
 * Official past-paper questions are never auto-approved or auto-withdrawn (their keys follow rule 5).
 *
 * All LLM calls go through src/lib/llm.ts (rule 7). The LLM never marks students (rule 2).
 */
import type { SubjectGroup } from "@/config/neetPattern";
import { getLLM, type LLMProvider } from "@/lib/llm";
import { SUBJECT_NAME, extractJson } from "@/lib/agents/generator";
import type { OptionLabel } from "@/lib/types";

export const GATE_VERSION = "gate-v1";
const LABELS: OptionLabel[] = ["A", "B", "C", "D"];
/** Optional stronger / different model for checks (env LLM_CHECK_MODEL); defaults to LLM_MODEL. */
const checkModel = () => process.env.LLM_CHECK_MODEL || undefined;

export interface Verdict {
  ok: boolean;
  reason: string;
}

function parseVerdicts(text: string, n: number): (Verdict | null)[] {
  try {
    const results = (extractJson(text) as { results?: unknown }).results;
    if (!Array.isArray(results)) return Array(n).fill(null);
    return Array.from({ length: n }, (_, i) => {
      const r = results[i] as { ok?: unknown; reason?: unknown } | undefined;
      return r && typeof r.ok === "boolean" ? { ok: r.ok, reason: String(r.reason ?? "").slice(0, 300) } : null;
    });
  } catch {
    return Array(n).fill(null);
  }
}

// ── generated questions ─────────────────────────────────────────────────────

export interface QuestionForCheck {
  stem: string;
  options: Record<OptionLabel, string>;
  answer: OptionLabel;
  explanation: string;
}

export async function verifyQuestions(passage: string, qs: QuestionForCheck[], llm: LLMProvider = getLLM(), subject: SubjectGroup = "biology") {
  if (qs.length === 0) return { verdicts: [] as (Verdict | null)[], inputTokens: 0, outputTokens: 0 };
  const system = [
    `You are a strict NEET UG ${SUBJECT_NAME[subject]} examiner checking draft multiple-choice questions before students see them.`,
    "Use ONLY the NCERT passage given. For each question decide ok = true only if ALL hold:",
    "- the stated key is correct according to the passage;",
    "- exactly one option is correct; no other option can be defended from the passage;",
    "- the stem is clear, unambiguous, grammatical English and tests a real NCERT fact (not a trivial word);",
    "- the explanation agrees with the key and the passage.",
    "If in doubt, ok = false. Give a short reason either way. Reply with JSON only.",
  ].join("\n");
  const user = [
    "<passage>",
    passage,
    "</passage>",
    "",
    ...qs.map(
      (q, i) => `Q${i + 1}. ${q.stem}\n${LABELS.map((l) => `(${l}) ${q.options[l]}`).join("\n")}\nKey: ${q.answer}\nExplanation: ${q.explanation}`,
    ),
    "",
    'JSON shape: {"results":[{"ok":true,"reason":"…"}, …]} — one per question, in order.',
  ].join("\n");
  const r = await llm.complete({ system, messages: [{ role: "user", content: user }], maxTokens: 150 * qs.length + 100, timeoutMs: 90_000, temperature: 0, model: checkModel() });
  return { verdicts: parseVerdicts(r.text, qs.length), inputTokens: r.inputTokens, outputTokens: r.outputTokens };
}

/** The approval decision for one generated question. Every reason must be empty for approval. */
export function questionDecision(x: { answer: OptionLabel; warnings: string[]; solverAnswer: OptionLabel | null; verdict: Verdict | null }) {
  const reasons: string[] = [...x.warnings];
  if (x.solverAnswer === null) reasons.push("the blind solver gave no answer");
  else if (x.solverAnswer !== x.answer) reasons.push(`the blind solver chose ${x.solverAnswer}, not ${x.answer}`);
  if (!x.verdict) reasons.push("the checker gave no verdict");
  else if (!x.verdict.ok) reasons.push(`checker: ${x.verdict.reason || "not ok"}`);
  return { approve: reasons.length === 0, reasons };
}

// ── line cards ──────────────────────────────────────────────────────────────

const JUNK_ANY_CASE = /reprint|\btable\s*\d+\.\d+\s+[A-Z]|\bfig(ure)?\.?\s*\d+\.\d+\s*[a-z]?\s*$/i;
const JUNK = /\b\d+\.\d+\.\d+\.\d+|\b[A-Z]{3,}(?:\s+[A-Z:]{2,}){2,}/; // section numbers, PAGE HEADERS IN CAPITALS

/**
 * Structural problems that rule a card out without asking the checker (cheap, no LLM). Returns the reason, or null.
 * Kept loose on purpose: on 1,100 cards a human-style review had passed, these rules block only the garbled ones.
 * Missing context ("It is…") is left to the checker, because many such sentences are fine ("Thus, _____ is…").
 */
export function cardRuleProblem(prompt: string, answer: string): string | null {
  const blanks = (prompt.match(/_____/g) ?? []).length;
  if (blanks === 0) return "no blank";
  if (blanks > 3) return "too many blanks";
  if (JUNK_ANY_CASE.test(prompt) || JUNK.test(prompt)) return "contains a heading, table, figure label or page header";
  if (prompt.split(/\s+/).length > 60) return "too long for a card";
  if (!/\d/.test(answer) && answer.trim().length < 2) return "answer too short";
  return null;
}

export interface CardForCheck {
  prompt: string;
  answer: string;
}

export async function checkCards(cards: CardForCheck[], llm: LLMProvider = getLLM()) {
  if (cards.length === 0) return { verdicts: [] as (Verdict | null)[], inputTokens: 0, outputTokens: 0 };
  const system = [
    "You check fill-the-blank revision cards for NEET UG (Physics, Chemistry or Biology). Each card is an exact NCERT sentence with one key term",
    "blanked (_____), and the expected answer. ok = true only if ALL hold:",
    "- the blank is a key term of the subject a NEET student must recall (not an everyday word like 'secreted', 'diseases', 'value');",
    "- a student who knows the topic can work out the answer from the sentence alone (no missing 'it/this' context);",
    "- the sentence is clean (no headings, page headers, figure labels or table fragments) and the fact is correct;",
    "- the answer is the only sensible fill (not any item from a list).",
    "If in doubt, ok = false. Reply with JSON only.",
  ].join("\n");
  const user = [
    ...cards.map((c, i) => `${i + 1}. ${c.prompt}\n   answer: ${c.answer}`),
    "",
    'JSON shape: {"results":[{"ok":true,"reason":"…"}, …]} — one per card, in order.',
  ].join("\n");
  const r = await llm.complete({ system, messages: [{ role: "user", content: user }], maxTokens: 60 * cards.length + 100, temperature: 0, model: checkModel() });
  return { verdicts: parseVerdicts(r.text, cards.length), inputTokens: r.inputTokens, outputTokens: r.outputTokens };
}

// ── safety nets ─────────────────────────────────────────────────────────────

/** Distinct students reporting the same item before it is taken away from students automatically. */
export const REPORTS_TO_WITHDRAW = 2;
export const HEALTH = { minAnswers: 30, maxCorrectForWrongKey: 0.25, minSameWrong: 0.5, minDiscrimination: -0.05 } as const;

export interface ItemStats {
  n: number;
  pCorrect: number;
  topWrongShare: number;
  discrimination: number | null;
}

/** Why a live generated question should be withdrawn from its answer statistics, or null if it looks healthy. */
export function healthProblem(s: ItemStats): string | null {
  if (s.n < HEALTH.minAnswers) return null;
  if (s.pCorrect <= HEALTH.maxCorrectForWrongKey && s.topWrongShare >= HEALTH.minSameWrong) {
    return `most students (${Math.round(s.topWrongShare * 100)}%) chose the same wrong option: the key may be wrong`;
  }
  if (s.discrimination !== null && s.discrimination < HEALTH.minDiscrimination) {
    return "students with higher scores got it wrong more often than weaker students";
  }
  return null;
}
