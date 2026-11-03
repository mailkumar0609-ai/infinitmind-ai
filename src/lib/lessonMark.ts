import type { OptionLabel } from "@/lib/types";

/** Marks a student's answers to a lesson's 3-question check: plain code, never a model (CLAUDE.md rule 2). */
export function markCheck(check: { answer: OptionLabel }[], picked: (OptionLabel | null)[]): { correct: number; total: number; right: boolean[] } {
  const right = check.map((q, i) => picked[i] === q.answer);
  return { correct: right.filter(Boolean).length, total: check.length, right };
}

export const SECTION_ID_RE = /^(bio|phy|che)1[12]-(ch|x)\d{2}-s[\d.]{1,10}$/;
