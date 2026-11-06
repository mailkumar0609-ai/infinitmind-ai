/**
 * Goal blueprint — the full, honest plan from today's predicted score to the student's target NEET score.
 * Deterministic (no LLM), built only from the student's own answers, NEET chapter weightage (the forecast the score
 * predictor uses), the course calendar (course.ts) and NEET marking (+4 / −1). It never promises a score.
 *
 *   subjects  the target split over Physics / Chemistry / Biology by how many marks each still has room for, and what
 *             that means in the exam: right answers needed if every question is attempted, and the accuracy needed
 *   chapters  every chapter with its expected questions in the paper, the student's accuracy, a status
 *             (strong / build / fix / new) against the subject's needed accuracy, and the marks at stake
 *   blocks    the road in blocks between the dated checkpoints: chapters the course teaches in that block, weak
 *             chapters to fix (most marks first, spread over the learning blocks), mocks, questions, and the score
 *             to reach by the block's end; blocks after the revision start are revision rounds
 */
import type { SubjectGroup } from "@/config/neetPattern";
import type { CourseSlot } from "./course";

export type ChapterStatus = "strong" | "build" | "fix" | "new";

export interface BlueprintInput {
  target: number;
  parts: { group: SubjectGroup; score: number; max: number; questions: number; accuracy: number | null }[];
  chapters: { chapterId: string; name: string; group: SubjectGroup; questions: number; accuracy: number; answered: number }[];
  slots: CourseSlot[];
  /** Score checkpoints from today on (roadmap), the last one on the exam day. */
  checkpoints: { date: string; score: number }[];
  today: string;
  revisionStart: string;
  mockEveryDays: number;
  revisionMockEveryDays: number;
  questionsPerDay: number;
}

export interface SubjectTarget {
  group: SubjectGroup;
  now: number;
  target: number;
  max: number;
  questions: number;
  /** Right answers needed when all questions are attempted (+4 / −1). */
  correctNeeded: number;
  accuracyNeeded: number;
  accuracyNow: number | null;
}

export interface ChapterTarget {
  chapterId: string;
  name: string;
  group: SubjectGroup;
  questions: number;
  accuracy: number;
  answered: number;
  status: ChapterStatus;
  /** Marks won if this chapter reached the subject's needed accuracy. */
  marks: number;
}

export interface Block {
  from: string;
  to: string;
  phase: "learn" | "revision";
  /** Score to reach by `to` (the checkpoint). */
  score: number;
  learn: { chapterId: string; name: string; group: SubjectGroup }[];
  fix: { chapterId: string; name: string; group: SubjectGroup; marks: number }[];
  mocks: number;
  questions: number;
  /** Revision round number (1, 2, …) for revision blocks. */
  round: number | null;
  final: boolean;
}

export interface Blueprint {
  subjects: SubjectTarget[];
  chapters: ChapterTarget[];
  blocks: Block[];
}

/** Below this many answers a chapter is "new": its accuracy is mostly the student's average. */
export const NEW_BELOW = 3;
export const BUILD_FROM = 0.6;
/** Weak chapters to fix in one learning block, at most. */
export const FIX_PER_BLOCK = 4;
const DAY = 86_400_000;
const dayNo = (iso: string) => Math.round(Date.parse(`${iso}T00:00:00Z`) / DAY);

/** Right answers needed for `score` out of `n` questions when all are attempted: 4c − (n − c) = score. */
export const correctFor = (score: number, n: number) => Math.min(n, Math.max(0, Math.ceil((score + n) / 5)));

/** Split the target over subjects in proportion to each subject's room to grow; the parts add up to the target. */
export function splitTarget(target: number, parts: BlueprintInput["parts"]): Record<SubjectGroup, number> {
  const now = parts.reduce((a, p) => a + p.score, 0);
  const out = {} as Record<SubjectGroup, number>;
  const room = parts.reduce((a, p) => a + Math.max(0, p.max - p.score), 0);
  for (const p of parts) {
    const share = target >= now ? (room > 0 ? (Math.max(0, p.max - p.score) / room) * (target - now) : 0) + p.score : now > 0 ? (p.score * target) / now : 0;
    out[p.group] = Math.min(p.max, Math.round(share));
  }
  // rounding: put the difference on the subject with the most room (never above its maximum)
  const diff = target - parts.reduce((a, p) => a + out[p.group], 0);
  if (diff !== 0) {
    const p = [...parts].sort((a, b) => b.max - out[b.group] - (a.max - out[a.group]))[0];
    out[p.group] = Math.min(p.max, out[p.group] + diff);
  }
  return out;
}

export function blueprint(x: BlueprintInput): Blueprint {
  const split = splitTarget(x.target, x.parts);
  const subjects: SubjectTarget[] = x.parts.map((p) => {
    const c = correctFor(split[p.group], p.questions);
    return { group: p.group, now: p.score, target: split[p.group], max: p.max, questions: p.questions, correctNeeded: c, accuracyNeeded: c / p.questions, accuracyNow: p.accuracy };
  });
  const need = new Map(subjects.map((s) => [s.group, s.accuracyNeeded]));

  const chapters: ChapterTarget[] = x.chapters
    .map((c) => {
      const goal = need.get(c.group) ?? 0.85;
      const status: ChapterStatus = c.answered < NEW_BELOW ? "new" : c.accuracy >= goal ? "strong" : c.accuracy >= BUILD_FROM ? "build" : "fix";
      return { ...c, status, marks: Math.round(c.questions * 5 * Math.max(0, goal - c.accuracy)) };
    })
    .sort((a, b) => b.marks - a.marks || b.questions - a.questions || a.chapterId.localeCompare(b.chapterId));

  // blocks between checkpoints, starting today
  const t0 = dayNo(x.today);
  const rev = dayNo(x.revisionStart);
  const cps = x.checkpoints.filter((c) => dayNo(c.date) > t0);
  const blocks: Block[] = [];
  let from = t0;
  for (const [i, cp] of cps.entries()) {
    const to = dayNo(cp.date);
    const days = Math.max(1, to - from);
    const phase = from >= rev ? "revision" : "learn";
    const learn = x.slots
      .filter((s) => dayNo(s.start) <= to && dayNo(s.end) >= from && dayNo(s.start) < rev)
      .map((s) => ({ chapterId: s.chapterId, name: s.name, group: s.group }));
    blocks.push({
      from: new Date(from * DAY).toISOString().slice(0, 10),
      to: cp.date,
      phase,
      score: cp.score,
      learn: phase === "learn" ? learn : [],
      fix: [],
      mocks: Math.floor(days / (phase === "revision" ? x.revisionMockEveryDays : x.mockEveryDays)),
      questions: days * x.questionsPerDay,
      round: null,
      final: i === cps.length - 1,
    });
    from = to;
  }
  let round = 0;
  for (const b of blocks) if (b.phase === "revision") b.round = ++round;

  // weak chapters the course has already taught (or never schedules ahead): fix them, most marks first, early blocks first
  const ahead = new Set(x.slots.filter((s) => dayNo(s.end) >= t0 && dayNo(s.start) < rev).map((s) => s.chapterId));
  const toFix = chapters.filter((c) => (c.status === "fix" || c.status === "build") && !ahead.has(c.chapterId) && c.marks > 0);
  const learning = blocks.filter((b) => b.phase === "learn");
  const targets = learning.length ? learning : blocks.slice(0, 1);
  let k = 0;
  for (const b of targets) {
    while (b.fix.length < FIX_PER_BLOCK && k < toFix.length) {
      const c = toFix[k++];
      b.fix.push({ chapterId: c.chapterId, name: c.name, group: c.group, marks: c.marks });
    }
  }
  return { subjects, chapters, blocks };
}
