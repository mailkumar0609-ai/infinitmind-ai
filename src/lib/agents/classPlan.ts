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
  /** For the schedule: subject, printed section number ("5.2"), and the chapter's place in the NCERT books. */
  subject?: string;
  sectionNo?: string;
  chapterOrder?: number;
  chapterName?: string;
}

/** "5.10" after "5.2" (printed order). */
const secCmp = (a = "", b = "") => {
  const x = a.split(".").map(Number), y = b.split(".").map(Number);
  for (let i = 0; i < Math.max(x.length, y.length); i++) if ((x[i] ?? 0) !== (y[i] ?? 0)) return (x[i] ?? 0) - (y[i] ?? 0);
  return 0;
};

/**
 * The student's class timetable, like a coaching course: every subject has its own sequence (a chapter is finished
 * section by section in printed order before the next starts; a chapter already begun comes first, then the plan's
 * weak chapters, then this week's chapters, then the NCERT book order), and the days take turns across subjects so
 * no subject is left behind. Classes finished today stay on today's list (ticked); the rest of the queue is cut into
 * days of `perDay` classes.
 */
export function buildSchedule(
  cands: ClassCandidate[],
  plan: { fix: string[]; learn: string[] },
  doneIds: Set<string>,
  doneToday: string[],
  subjects: string[],
  perDay: number,
  days: number,
): { today: ClassCandidate[]; upcoming: ClassCandidate[][]; queue: ClassCandidate[] } {
  const byId = new Map(cands.map((c) => [c.sectionId, c]));
  const started = new Set(cands.filter((c) => doneIds.has(c.sectionId)).map((c) => c.chapterId));
  const rank = (ch: string, order = 9999) => {
    const fix = plan.fix.indexOf(ch), learn = plan.learn.indexOf(ch);
    const head = fix >= 0 ? 1 : learn >= 0 ? 2 : 3;
    return [started.has(ch) ? 0 : head, fix >= 0 ? fix : learn >= 0 ? learn : order];
  };
  const perSubject = subjects.map((s) =>
    cands
      .filter((c) => (c.subject ?? "") === s && !doneIds.has(c.sectionId))
      .sort((a, b) => {
        const [ra, oa] = rank(a.chapterId, a.chapterOrder), [rb, ob] = rank(b.chapterId, b.chapterOrder);
        return ra - rb || oa - ob || a.chapterId.localeCompare(b.chapterId) || secCmp(a.sectionNo, b.sectionNo);
      }),
  );
  // anything without a known subject goes last, in its own lane
  perSubject.push(cands.filter((c) => !subjects.includes(c.subject ?? "") && !doneIds.has(c.sectionId)));
  // the first subject is the one with a begun chapter, else the plan's first chapter (else the subject order)
  const head = (l: ClassCandidate[]) => (l.length ? rank(l[0].chapterId, l[0].chapterOrder) : [9, 0]);
  const first = perSubject.reduce((best, l, i) => {
    const [r, o] = head(l), [br, bo] = head(perSubject[best]);
    return r < br || (r === br && r < 3 && o < bo) ? i : best;
  }, 0);
  const lanes = [...perSubject.slice(first), ...perSubject.slice(0, first)].filter((l) => l.length);
  const queue: ClassCandidate[] = [];
  for (let i = 0; lanes.some((l) => i < l.length); i++) for (const l of lanes) if (i < l.length) queue.push(l[i]);
  const finishedToday = doneToday.map((id) => byId.get(id)).filter((c): c is ClassCandidate => !!c);
  const todayLeft = Math.max(0, perDay - finishedToday.length);
  const today = [...finishedToday, ...queue.slice(0, todayLeft)];
  const rest = queue.slice(todayLeft);
  const upcoming = Array.from({ length: days }, (_, d) => rest.slice(d * perDay, (d + 1) * perDay)).filter((d) => d.length);
  return { today, upcoming, queue };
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
