/**
 * Trap tags for past-paper questions (deterministic, no LLM — CLAUDE.md rule 2 spirit). The format (direct,
 * statement-based, assertion-reason …) is already stored as questions.style; this adds the traps a student can fall
 * into. The same patterns are applied to existing rows by migration 0034: keep them in step.
 */
export const TRAP_TAGS = ["negative", "combination"] as const;
export type TrapTag = (typeof TRAP_TAGS)[number];

/** "Which of the following is NOT …", "except", "incorrect", "false": the student must read for the negative. */
export const NEGATIVE_SRC =
  "\\b(except|incorrect|false|wrong)\\b|\\b(is|are|was|were|does|do|did)\\s+not\\b|\\bnot\\s+(correct|true|applicable|involved|a\\s+feature)\\b";
const NEGATIVE = new RegExp(NEGATIVE_SRC, "i");
/** "Choose the correct combination of …": the answer is a pairing of statements, so one wrong pair fails the item. */
export const COMBINATION_SRC = "\\b(correct|incorrect)\\s+(combination|answer\\s+pair)\\b|\\bmatch(ing)?\\s+(correctly|the\\s+following)\\b";
const COMBINATION = new RegExp(COMBINATION_SRC, "i");

export function trapTags(stem: string): TrapTag[] {
  const out: TrapTag[] = [];
  if (NEGATIVE.test(stem)) out.push("negative");
  if (COMBINATION.test(stem)) out.push("combination");
  return out;
}

export const TRAP_LABEL: Record<TrapTag, string> = {
  negative: "NOT question: read for the negative",
  combination: "Combination question: every pair must be right",
};
