/** Which piece a teacher sees next (pure). */
export type ReviewKind = "explanation" | "note";
export interface Reviewed {
  kind: ReviewKind;
  ref_id: string;
  content_hash: string;
  verdict: "ok" | "problem";
}
/** The first piece nobody has judged in its present form. A changed text has another hash and comes back. */
export function nextForTeacher(all: { kind: ReviewKind; id: string; hash: string }[], seen: Reviewed[]) {
  const done = new Set(seen.map((r) => `${r.kind}|${r.ref_id}|${r.content_hash}`));
  const open = all.filter((x) => !done.has(`${x.kind}|${x.id}|${x.hash}`));
  return { next: open[0] ?? null, left: open.length };
}
