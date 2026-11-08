/**
 * The personal line of the class opening: how the student did before on questions linked to this section (pure, tested).
 * A question counts once, by the student's latest answer; questions without a known key (answer null) or a BONUS key are skipped.
 */
export interface PastResponse {
  question_id: string;
  chosen: string | null;
  answered_at: string;
}

export function sectionRecord(responses: PastResponse[], keys: Map<string, string | null>): { tried: number; wrong: number } {
  const latest = new Map<string, PastResponse>();
  for (const r of responses) {
    const key = keys.get(r.question_id);
    if (!r.chosen || !key || key === "BONUS") continue;
    const prev = latest.get(r.question_id);
    if (!prev || r.answered_at > prev.answered_at) latest.set(r.question_id, r);
  }
  let wrong = 0;
  for (const [id, r] of latest) if (r.chosen !== keys.get(id)) wrong++;
  return { tried: latest.size, wrong };
}

/** Which message to say: null when there is nothing worth saying. */
export function personalKind(rec: { tried: number; wrong: number }): "classMineWrong" | "classMineRight" | null {
  if (rec.tried >= 1 && rec.wrong >= 1) return "classMineWrong";
  if (rec.tried >= 2 && rec.wrong === 0) return "classMineRight";
  return null;
}
