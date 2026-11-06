/**
 * Teach first — before today's questions, the mission teaches the exact thing the student keeps getting wrong, then
 * the questions test it, and three days later fresh questions check it was remembered.
 *
 *   pickTeachLines()  the NCERT lines behind the student's own recent mistakes in today's focus chapters (most missed,
 *                     most asked in NEET first); with no mistakes there yet, the most-asked lines not yet mastered.
 *                     A line taught in the last few days is not taught again (it waits for its re-check).
 *   pickExample()     one of the student's own wrong answers on those lines: what they chose, the right answer, and
 *                     the NCERT line the answer comes from — a worked example from real past papers, not invented.
 *   dueRetests()      lines taught RETEST_AFTER_DAYS ago that have not been re-checked yet.
 *   pickRetestQuestions()  fresh questions (never seen) that test exactly those lines.
 * Only approved material: real NCERT lines, approved revision cards, approved past questions with official keys.
 * Deterministic, no LLM, never marks (marking stays in marker.ts).
 */
export const TEACH_LINES = 3;
export const RETEST_AFTER_DAYS = 3;
export const RETEST_WINDOW_DAYS = 4;
export const RETEST_MAX = 2;
export const WRONG_WINDOW_DAYS = 30;
export const NO_REPEAT_DAYS = 6;

export type Tier = "gold" | "high" | "core" | "rest";
const TIER_SCORE: Record<Tier, number> = { gold: 4, high: 3, core: 2, rest: 1 };

export interface WrongAnswer {
  questionId: string;
  chapterId: string | null;
  chosen: string | null;
  /** IST date of the attempt. */
  day: string;
}

export interface LineFacts {
  chapterId: string;
  tier: Tier;
  /** Past NEET questions that test this line. */
  asked: number;
}

export interface TeachInput {
  today: string;
  focusChapters: string[];
  wrongs: WrongAnswer[];
  linesOfQuestion: Map<string, { lineId: string; tier: Tier }[]>;
  lineFacts: Map<string, LineFacts>;
  /** The student's status on a line (line mastery model). */
  statusOf: (lineId: string) => "unseen" | "practised" | "mastered" | "fading";
  /** Lines of the focus chapters to fall back on (any order). */
  chapterLines: string[];
  /** Lines taught on earlier days: line → IST date taught. */
  taught: Map<string, string>;
}

const days = (a: string, b: string) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000);

export interface TeachLine {
  lineId: string;
  /** How many of the student's recent wrong answers came from this line. */
  missed: number;
}

export function pickTeachLines(x: TeachInput, max = TEACH_LINES): TeachLine[] {
  const focus = new Set(x.focusChapters);
  const recent = (lineId: string) => {
    const d = x.taught.get(lineId);
    return d !== undefined && days(d, x.today) < NO_REPEAT_DAYS;
  };
  const missed = new Map<string, number>();
  for (const w of x.wrongs) {
    if (!w.chapterId || !focus.has(w.chapterId) || days(w.day, x.today) > WRONG_WINDOW_DAYS) continue;
    for (const l of x.linesOfQuestion.get(w.questionId) ?? []) missed.set(l.lineId, (missed.get(l.lineId) ?? 0) + 1);
  }
  const score = (id: string, m: number) => {
    const f = x.lineFacts.get(id);
    return m * 10 + (f ? TIER_SCORE[f.tier] + Math.min(5, f.asked) * 0.5 : 0);
  };
  const fromMistakes = [...missed]
    .filter(([id]) => !recent(id) && x.statusOf(id) !== "mastered")
    .sort((a, b) => score(b[0], b[1]) - score(a[0], a[1]) || a[0].localeCompare(b[0]))
    .map(([lineId, m]) => ({ lineId, missed: m }));
  const out = fromMistakes.slice(0, max);
  if (out.length < max) {
    const used = new Set(out.map((l) => l.lineId));
    const fill = x.chapterLines
      .filter((id) => !used.has(id) && !recent(id) && x.statusOf(id) !== "mastered" && x.lineFacts.get(id) && x.lineFacts.get(id)!.tier !== "rest" && focus.has(x.lineFacts.get(id)!.chapterId))
      .sort((a, b) => score(b, 0) - score(a, 0) || a.localeCompare(b));
    for (const id of fill) {
      if (out.length >= max) break;
      out.push({ lineId: id, missed: 0 });
    }
  }
  return out;
}

/** The student's most recent wrong answer that comes from one of the taught lines (or, failing that, a focus chapter). */
export function pickExample(x: Pick<TeachInput, "wrongs" | "linesOfQuestion" | "focusChapters">, lines: TeachLine[]): { questionId: string; chosen: string | null; lineId: string | null } | null {
  const ids = new Set(lines.map((l) => l.lineId));
  const newest = [...x.wrongs].sort((a, b) => b.day.localeCompare(a.day));
  for (const w of newest) {
    const hit = (x.linesOfQuestion.get(w.questionId) ?? []).find((l) => ids.has(l.lineId));
    if (hit) return { questionId: w.questionId, chosen: w.chosen, lineId: hit.lineId };
  }
  const focus = new Set(x.focusChapters);
  const any = newest.find((w) => w.chapterId && focus.has(w.chapterId));
  return any ? { questionId: any.questionId, chosen: any.chosen, lineId: null } : null;
}

/** Lines taught RETEST_AFTER_DAYS..RETEST_AFTER_DAYS+RETEST_WINDOW_DAYS ago that were not re-checked yet. */
export function dueRetests(taught: Map<string, string>, retested: Set<string>, today: string): string[] {
  return [...taught]
    .filter(([id, d]) => !retested.has(id) && days(d, today) >= RETEST_AFTER_DAYS && days(d, today) < RETEST_AFTER_DAYS + RETEST_WINDOW_DAYS)
    .sort((a, b) => a[1].localeCompare(b[1]) || a[0].localeCompare(b[0]))
    .map(([id]) => id);
}

/** Fresh questions (never seen, not already in the mission) that test the given lines: one per line, at most RETEST_MAX. */
export function pickRetestQuestions(lines: string[], questionsOfLine: Map<string, string[]>, seen: Set<string>, exclude: Set<string>, max = RETEST_MAX): { questionId: string; lineId: string }[] {
  const out: { questionId: string; lineId: string }[] = [];
  const used = new Set(exclude);
  for (const lineId of lines) {
    if (out.length >= max) break;
    const q = (questionsOfLine.get(lineId) ?? []).filter((id) => !seen.has(id) && !used.has(id)).sort()[0];
    if (q) {
      out.push({ questionId: q, lineId });
      used.add(q);
    }
  }
  return out;
}
