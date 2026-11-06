/**
 * Biology diagram questions inside every practice set, at the real paper's rate (BIO_DIAGRAM_SHARE, config).
 * Pure and deterministic. A set that is short of diagram questions has some of its Biology questions REPLACED, in
 * place, by diagram questions of the same subject (Botany for Botany, Zoology for Zoology, so section counts stay as
 * in the paper): from the same chapter as the replaced question first, then from the set's other chapters, then
 * (only when `anyChapter`) from any chapter; unseen before seen. Questions in `keep` (e.g. review items) are never
 * replaced. Nothing is added when the bank has no suitable diagram question.
 */
import { BIO_DIAGRAM_MIN_SET, BIO_DIAGRAM_SHARE, SUBJECT_GROUPS, type SubjectId } from "@/config/neetPattern";

export interface DiagramPoolQ {
  id: string;
  subject: SubjectId;
  chapterId: string;
  diagram: boolean;
  seen: boolean;
}

const isBio = (s: SubjectId) => SUBJECT_GROUPS.biology.includes(s);

/** Diagram questions a set with `bio` Biology questions should carry. */
export function diagramTarget(bio: number): number {
  return bio < BIO_DIAGRAM_MIN_SET ? 0 : Math.max(1, Math.round(bio * BIO_DIAGRAM_SHARE));
}

export function withDiagrams(ids: string[], pool: DiagramPoolQ[], opts: { keep?: Set<string>; anyChapter?: boolean } = {}): string[] {
  const byId = new Map(pool.map((q) => [q.id, q]));
  const out = [...ids];
  const inSet = new Set(out);
  const bio = out.map((id) => byId.get(id)).filter((q): q is DiagramPoolQ => !!q && isBio(q.subject));
  let need = diagramTarget(bio.length) - bio.filter((q) => q.diagram).length;
  if (need <= 0) return out;
  const chapters = new Set(bio.map((q) => q.chapterId));
  const candidates = pool.filter((q) => q.diagram && isBio(q.subject) && !inSet.has(q.id) && (opts.anyChapter || chapters.has(q.chapterId)));
  const rank = (q: DiagramPoolQ) => (q.seen ? 1 : 0);
  // replaceable: Biology, not a diagram, not kept; from the end of the set backwards (lowest priority last in a set)
  const replaceable = () => out.map((id, i) => ({ q: byId.get(id), i })).filter((x) => x.q && isBio(x.q.subject) && !x.q.diagram && !opts.keep?.has(x.q.id)).reverse();
  const swap = (i: number, c: DiagramPoolQ) => {
    inSet.delete(out[i]);
    out[i] = c.id;
    inSet.add(c.id);
    need--;
  };
  // pass 1: same chapter as a replaced question
  for (const r of replaceable()) {
    if (need <= 0) break;
    const c = candidates.filter((x) => !inSet.has(x.id) && x.chapterId === r.q!.chapterId && x.subject === r.q!.subject).sort((a, b) => rank(a) - rank(b) || a.id.localeCompare(b.id))[0];
    if (c) swap(r.i, c);
  }
  // pass 2: any allowed chapter, same subject
  for (const r of replaceable()) {
    if (need <= 0) break;
    const c = candidates.filter((x) => !inSet.has(x.id) && x.subject === r.q!.subject).sort((a, b) => rank(a) - rank(b) || a.id.localeCompare(b.id))[0];
    if (c) swap(r.i, c);
  }
  return out;
}
