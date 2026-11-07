/**
 * The AI teacher's classes inside the student's plan (pure, tested).
 *   pickTodayClass()   which class to offer today: a section of the plan's chapters (weak chapters to fix first, then
 *                      this week's chapters to learn) with a ready class the student has not finished, the section
 *                      NEET asks most first; else the most-asked ready class not finished yet.
 *   linesForQuestion() the NCERT lines of the section a class question tests (most shared content words), so its
 *                      answer counts for those lines in the memory model.
 *   markClass()        the check marked by code (rule 2): never trusts a score sent by the browser.
 */
export interface ClassCandidate {
  sectionId: string;
  chapterId: string;
  title: string;
  asked: number;
}

export function pickTodayClass(cands: ClassCandidate[], plan: { fix: string[]; learn: string[] }, done: Set<string>): ClassCandidate | null {
  const open = cands.filter((c) => !done.has(c.sectionId));
  const byAsked = (a: ClassCandidate, b: ClassCandidate) => b.asked - a.asked || a.sectionId.localeCompare(b.sectionId);
  for (const ch of [...plan.fix, ...plan.learn]) {
    const best = open.filter((c) => c.chapterId === ch).sort(byAsked)[0];
    if (best) return best;
  }
  return open.sort(byAsked)[0] ?? null;
}

const words = (s: string) => new Set((s.toLowerCase().match(/[a-z]{4,}/g) ?? []).filter((w) => !STOP.has(w)));
const STOP = new Set("which that with from this these those their there following correct incorrect statement statements about given true false option options none both only also into have been were than they them what when where while".split(" "));

export function linesForQuestion(q: { stem: string; options: Record<string, string>; answer: string }, lines: { id: string; text: string }[], n = 2): string[] {
  const qw = words(`${q.stem} ${q.options[q.answer] ?? ""}`);
  return lines
    .map((l) => ({ id: l.id, s: [...words(l.text)].filter((w) => qw.has(w)).length }))
    .filter((x) => x.s >= 2)
    .sort((a, b) => b.s - a.s)
    .slice(0, n)
    .map((x) => x.id);
}

export function markClass(answers: string[], picked: (string | null)[]): { correct: number; total: number; right: boolean[] } {
  const right = answers.map((a, i) => picked[i] === a);
  return { correct: right.filter(Boolean).length, total: answers.length, right };
}
