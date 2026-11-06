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
import { BOARD_EXAMS, DROPPER_REBUILD_SHARE, LAST_DAYS, SCHOOL_YEAR_END, TRACKS, type StudyStage } from "@/config/tracks";
import type { CourseSlot } from "./course";

export type ChapterStatus = "strong" | "build" | "fix" | "new";

export interface BlueprintInput {
  /** Null: no target yet (a syllabus-only plan, no score targets). */
  target: number | null;
  parts: { group: SubjectGroup; score: number; max: number; questions: number; accuracy: number | null }[];
  chapters: { chapterId: string; name: string; group: SubjectGroup; questions: number; accuracy: number; answered: number }[];
  slots: CourseSlot[];
  /** Score checkpoints from today on (roadmap), the last one on the exam day; score null without a target. */
  checkpoints: { date: string; score: number | null }[];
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
  /** Score to reach by `to` (the checkpoint); null without a target. */
  score: number | null;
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
/** Chapter accuracy aimed at when the student has no target yet (the predictor's TARGET_ACC). */
export const DEFAULT_GOAL_ACC = 0.85;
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
  const target = x.target;
  const split = target === null ? null : splitTarget(target, x.parts);
  const subjects: SubjectTarget[] = !split ? [] : x.parts.map((p) => {
    const c = correctFor(split[p.group], p.questions);
    return { group: p.group, now: p.score, target: split[p.group], max: p.max, questions: p.questions, correctNeeded: c, accuracyNeeded: c / p.questions, accuracyNow: p.accuracy };
  });
  const need = new Map(subjects.map((s) => [s.group, s.accuracyNeeded]));

  const chapters: ChapterTarget[] = x.chapters
    .map((c) => {
      const goal = need.get(c.group) ?? DEFAULT_GOAL_ACC;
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
    // each chapter once: in the block where it starts (a chapter already under way counts from today)
    const learn = x.slots
      .filter((s) => dayNo(s.end) >= t0 && dayNo(s.start) < rev)
      .filter((s) => {
        const d = Math.max(dayNo(s.start), t0);
        return d >= from && (d < to || (i === cps.length - 1 && d <= to));
      })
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

/** Monthly dates from today to the exam (the exam is the last), for a plan without score checkpoints. */
export function monthlyDates(today: string, exam: string, every = 30): { date: string; score: null }[] {
  const out: { date: string; score: null }[] = [];
  for (let d = dayNo(today) + every; d < dayNo(exam) - every / 2; d += every) out.push({ date: new Date(d * DAY).toISOString().slice(0, 10), score: null });
  out.push({ date: exam, score: null });
  return out;
}

export type PhaseKey = "c11_school11" | "c11_school12" | "c12_learn" | "boards" | "sprint" | "d_rebuild" | "d_cover" | "d_revise" | "last";

export interface Phase {
  key: PhaseKey;
  from: string;
  to: string;
  /** Days between full mocks in this phase (null: no full mocks, e.g. board exams). */
  mockEveryDays: number | null;
}

/**
 * The student's year at a glance, by study stage (config: TRACKS, BOARD_EXAMS, SCHOOL_YEAR_END):
 *   Class 11  Class 11 syllabus with school → Class 12 syllabus + weekly Class 11 revision → board exams → sprint → last days
 *   Class 12  finish Class 12 and revise Class 11 → board exams → sprint → last days
 *   Dropper   rebuild the weakest high-weight chapters → full syllabus, test-led → revision rounds → last days
 * Phases are cut at today; a phase already over is left out.
 */
export function stagePhases(stage: StudyStage, today: string, exam: string, revisionStart: string): Phase[] {
  const t = TRACKS[stage];
  const year = Number(exam.slice(0, 4));
  const last = new Date((dayNo(exam) - LAST_DAYS) * DAY).toISOString().slice(0, 10);
  const boardsFrom = `${year}-${BOARD_EXAMS.from}`;
  const boardsTo = `${year}-${BOARD_EXAMS.to}`;
  const raw: Phase[] = [];
  const add = (key: PhaseKey, from: string, to: string, mock: number | null) => {
    if (to > from) raw.push({ key, from, to, mockEveryDays: mock });
  };
  if (stage === "dropper") {
    const learnFrom = today < revisionStart ? today : revisionStart;
    const cut = new Date(Math.round(dayNo(learnFrom) + Math.max(30, (dayNo(revisionStart) - dayNo(learnFrom)) * DROPPER_REBUILD_SHARE)) * DAY).toISOString().slice(0, 10);
    add("d_rebuild", learnFrom, cut < revisionStart ? cut : revisionStart, t.mockEveryDays);
    add("d_cover", cut, revisionStart, t.mockEveryDays);
    add("d_revise", revisionStart, last, t.finalMockEveryDays);
  } else {
    if (stage === "class11") {
      const schoolEnd = `${year - 1}-${SCHOOL_YEAR_END}`;
      add("c11_school11", "0000-01-01", schoolEnd, t.mockEveryDays);
      add("c11_school12", schoolEnd, boardsFrom, t.mockEveryDays);
    } else {
      add("c12_learn", "0000-01-01", boardsFrom, t.mockEveryDays);
    }
    add("boards", boardsFrom, boardsTo, null);
    add("sprint", boardsTo, last, t.finalMockEveryDays);
  }
  add("last", last, exam, null);
  return raw.filter((p) => p.to > today).map((p) => ({ ...p, from: p.from < today ? today : p.from }));
}

/** What the shared builder needs: the Goal Agent's plan, the stored prediction and the course (any may be missing). */
export interface PlanSources {
  stage: StudyStage;
  today: string;
  exam: string;
  goal: {
    target: number | null;
    projected: number | null;
    mockEveryDays: number;
    missionSize: number;
    roadmap: { checkpoints: { date: string; score: number; state: string }[]; reviseFrom: string | null; names: Record<string, string> } | null;
  } | null;
  prediction: {
    enoughData: boolean;
    parts: { group: SubjectGroup; prediction: { score: number | null; maxScore: number; accuracy: number | null } }[];
    chapters?: { chapterId: string; questions: number; accuracy: number; answered: number }[];
  } | null;
  course: { revisionStart: string; slots: CourseSlot[]; daily: { questions: number }; now: { current: CourseSlot | null }[] } | null;
  questionsOf: (g: SubjectGroup) => number;
}

const GROUP_BY_PREFIX: Record<string, SubjectGroup> = { phy: "physics", che: "chemistry", bio: "biology" };

/** The one place the full plan is built: the /plan/goal page shows it, the daily mission job follows its current block. */
export function buildPlan(x: PlanSources) {
  const rm = x.goal?.roadmap ?? null;
  const revisionStart = x.course?.revisionStart ?? rm?.reviseFrom ?? x.today;
  const scored = !!(x.goal && rm && x.goal.target !== null && x.goal.projected !== null && x.prediction?.enoughData);
  const target = scored ? x.goal!.target : null;
  const names = new Map<string, string>([...Object.entries(rm?.names ?? {}), ...(x.course?.slots ?? []).map((s) => [s.chapterId, s.name] as [string, string])]);
  const t = TRACKS[x.stage];
  const bp = blueprint({
    target,
    parts: scored
      ? x.prediction!.parts.map((p) => ({ group: p.group, score: p.prediction.score ?? 0, max: p.prediction.maxScore, questions: x.questionsOf(p.group), accuracy: p.prediction.accuracy }))
      : [],
    chapters: (x.prediction?.chapters ?? []).map((c) => ({ ...c, name: names.get(c.chapterId) ?? c.chapterId, group: GROUP_BY_PREFIX[c.chapterId.slice(0, 3)] ?? "biology" })),
    slots: x.course?.slots ?? [],
    checkpoints: scored ? rm!.checkpoints.filter((c) => c.state !== "met" && c.state !== "missed") : monthlyDates(x.today, x.exam),
    today: x.today,
    revisionStart,
    mockEveryDays: x.goal?.mockEveryDays ?? t.mockEveryDays,
    revisionMockEveryDays: t.finalMockEveryDays,
    questionsPerDay: x.goal?.missionSize ?? x.course?.daily.questions ?? 20,
  });
  // what the daily mission works on now: the course's chapter in each subject + this block's weak chapters
  const focusNow = {
    learn: (x.course?.now ?? []).map((n) => n.current?.chapterId).filter((id): id is string => !!id),
    fix: (bp.blocks[0]?.fix ?? []).map((c) => c.chapterId),
  };
  return { bp, scored, target, revisionStart, phases: stagePhases(x.stage, x.today, x.exam, revisionStart), focusNow };
}
