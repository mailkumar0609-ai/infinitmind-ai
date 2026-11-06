/**
 * Study tracks: how the course is paced for a Class 11 student, a Class 12 student and a dropper (one more year after
 * a first NEET attempt). Rules live here, the planner (`src/lib/agents/course.ts`) only applies them (CLAUDE.md rule 3).
 *
 *  - class11: new to NEET, school alongside. Learns Class 11 first, then Class 12, slowly; more reading than practice;
 *    a mock every 4 weeks; a long final revision.
 *  - class12: Class 12 is new, Class 11 needs revising. Learns Class 12 first, then revises Class 11; even mix;
 *    a mock every 2 weeks, then frequent mocks in the final months.
 *  - dropper: has seen the whole syllabus once. Goes through every chapter again, the most-asked chapters first;
 *    mostly practice; a mock every week, then every 2 days at the end.
 */
export type StudyStage = "class11" | "class12" | "dropper";

export interface TrackRules {
  /** Order of NCERT classes in the learning phase; "weight" = all chapters together, most-asked first. */
  order: "11-then-12" | "12-then-11" | "weight";
  /** Share of daily study time spent learning (reading, lessons); the rest is practice questions. */
  learnShare: number;
  /** Default study hours a day (the student can study more; the split stays the same). */
  dailyHours: number;
  /** Days between full mocks while learning, and in the final revision phase. */
  mockEveryDays: number;
  finalMockEveryDays: number;
  /** Days before the exam kept for full-syllabus revision and mocks only. */
  revisionDays: number;
  /** Time on a chapter studied the second time (revision) compared with the first time. */
  repeatFactor: number;
}

export const TRACKS: Record<StudyStage, TrackRules> = {
  class11: { order: "11-then-12", learnShare: 0.6, dailyHours: 2, mockEveryDays: 28, finalMockEveryDays: 7, revisionDays: 90, repeatFactor: 0.5 },
  class12: { order: "12-then-11", learnShare: 0.4, dailyHours: 3, mockEveryDays: 14, finalMockEveryDays: 4, revisionDays: 75, repeatFactor: 0.5 },
  dropper: { order: "weight", learnShare: 0.2, dailyHours: 6, mockEveryDays: 7, finalMockEveryDays: 2, revisionDays: 60, repeatFactor: 0.6 },
};

/** Daily study hours a student can choose on /plan (migration 0030; null = the track's dailyHours). */
export const STUDY_HOUR_OPTIONS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10] as const;

/** The hours form field: "" = the track's default (null), one of STUDY_HOUR_OPTIONS, or undefined when invalid. */
export function parseStudyHours(v: unknown): number | null | undefined {
  const s = String(v ?? "");
  if (s === "") return null;
  const n = Number(s);
  return (STUDY_HOUR_OPTIONS as readonly number[]).includes(n) ? n : undefined;
}

/** Minutes of practice per question including checking the solution (practice questions a day = practice minutes / this). */
export const PRACTICE_MINUTES_PER_QUESTION = 2;
/** Learning share in the final revision phase (mostly mocks and practice for every track). */
export const REVISION_LEARN_SHARE = 0.2;
/** Fewest days a chapter gets, however rarely NEET asks it. */
export const MIN_CHAPTER_DAYS = 2;

/** NEET UG is usually held on the first Sunday of May. Approximate date until NTA announces it. */
export function examDate(year: number): Date {
  const d = new Date(Date.UTC(year, 4, 1));
  d.setUTCDate(1 + ((7 - d.getUTCDay()) % 7));
  return d;
}

/** The exam the student is preparing for: their target year if it is still ahead, else the next one (Class 11: one later). */
export function examYearFor(stage: StudyStage, targetYear: number | null, today: Date): number {
  const next = today < examDate(today.getUTCFullYear()) ? today.getUTCFullYear() : today.getUTCFullYear() + 1;
  if (targetYear && examDate(targetYear) > today) return targetYear;
  return stage === "class11" ? next + 1 : next;
}

/**
 * Class 12 board exams (CBSE and most state boards): usually mid-February to early April of the NEET year. Tentative,
 * shown as such; the plan keeps NEET work light in this window and runs a revision sprint after it.
 */
export const BOARD_EXAMS = { from: "02-15", to: "04-04" } as const;
/** The school year (Class 11 syllabus) ends on this day, then Class 12 starts. */
export const SCHOOL_YEAR_END = "03-31";
/** Final days before the exam: no new work, light mocks only. */
export const LAST_DAYS = 7;
/** Dropper: share of the learning window spent first on rebuilding the weakest high-weight chapters. */
export const DROPPER_REBUILD_SHARE = 0.3;
