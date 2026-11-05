import type { SubjectGroup, SubjectId } from "@/config/neetPattern";

/** Most questions one "answers for your prediction" test asks per subject group (keeps it to one sitting). */
export const MAX_PER_GROUP = 20;

/**
 * Sections for a short test that fills exactly what the score prediction is still missing (predictor parts:
 * Physics 20, Chemistry 20, Biology 40 answers). Biology is split evenly over Botany and Zoology. Empty when nothing
 * is missing.
 */
export function predictionSections(neededBy: Partial<Record<SubjectGroup, number>>): { subject: SubjectId; questions: number }[] {
  const out: { subject: SubjectId; questions: number }[] = [];
  const n = (g: SubjectGroup) => Math.min(MAX_PER_GROUP, Math.max(0, Math.ceil(neededBy[g] ?? 0)));
  if (n("physics")) out.push({ subject: "physics", questions: n("physics") });
  if (n("chemistry")) out.push({ subject: "chemistry", questions: n("chemistry") });
  const b = n("biology");
  if (b) {
    out.push({ subject: "botany", questions: Math.ceil(b / 2) });
    out.push({ subject: "zoology", questions: Math.floor(b / 2) || 0 });
  }
  return out.filter((s) => s.questions > 0);
}
