/**
 * Generator agent — drafts new MCQs for high-probability concepts, grounded on the NCERT passage.
 *
 * Rules (see CLAUDE.md):
 *  - Every generated question is saved with status "draft". A human must approve it
 *    (status "approved") before any student sees it.
 *  - The NCERT reference (ncertRef) is mandatory.
 *  - Generation runs offline in batches, never live during a student's test.
 */

import type { Question, QuestionStyle } from "@/lib/types";

export interface GenerateRequest {
  conceptId: string;
  /** NCERT passage the question must be answerable from. */
  ncertPassage: string;
  ncertRef: string;
  style: QuestionStyle;
  difficulty: number; // 0–1
  count: number;
  /** Common wrong ideas from student data, used to build distractors. */
  commonMistakes?: string[];
}

export async function generateQuestions(_req: GenerateRequest): Promise<Question[]> {
  // TODO(Phase 1): call the LLM through src/lib/llm.ts, validate the JSON with zod,
  // and return questions with status "draft".
  throw new Error("generateQuestions is not implemented yet");
}
