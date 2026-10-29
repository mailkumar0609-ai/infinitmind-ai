/**
 * How much NCERT text the app shows (copyright readiness; docs/COMPLIANCE.md section 1).
 *
 * NCERT's April 2024 notice says reproducing its textbooks, in whole or in part, needs its permission. Until the
 * founder has that permission, the launch can run with NCERT_TEXT_MODE=extract: every NCERT line is cut to a short
 * extract, the chapter reader shows only the exam-relevant (gold / high) lines, and every page links to the full
 * chapter on ncert.nic.in. "full" (the default) shows the text as it is today.
 */
export type NcertTextMode = "full" | "extract";

export function ncertTextMode(env: Record<string, string | undefined> = process.env): NcertTextMode {
  return env.NCERT_TEXT_MODE === "extract" ? "extract" : "full";
}

/** Longest extract, in words, in extract mode. */
export const NCERT_EXTRACT_WORDS = 30;

/** Where the official NCERT textbook PDFs live. */
export const NCERT_PDF_BASE = "https://ncert.nic.in/textbook/pdf/";

/** Chapters in part 1 of each two-part book (part 2 continues the numbering): Physics 11/12, Chemistry 11/12. */
export const NCERT_PART1_CHAPTERS: Record<string, number> = { phy11: 7, phy12: 8, che11: 6, che12: 5 };

/** Book code prefix per subject and class (kebo = Class 11 Biology, lech = Class 12 Chemistry, …). */
export const NCERT_BOOK_CODES: Record<string, string> = {
  bio11: "kebo", bio12: "lebo", phy11: "keph", phy12: "leph", che11: "kech", che12: "lech",
};

/**
 * AI helpers (doubt tutor, NCERT explanations, study agent): daily limits per student, India date. They keep the
 * monthly AI budget (LLM_MONTHLY_TOKEN_BUDGET) fair across students. An explanation served from the shared cache
 * does not count; only newly written ones do.
 */
export const AI_DAILY_LIMITS = { tutor: 20, explain: 30, agent: 10 } as const;
export type AiKind = keyof typeof AI_DAILY_LIMITS;

/**
 * Meaning search: a passage found only by meaning (no keyword match) is kept when its similarity to the query is at
 * least this. gte-small scores related text ~0.85–0.92 and unrelated NCERT text up to ~0.83 (measured 2026-10-29).
 */
export const SEMANTIC_MIN_SIM = 0.85;
