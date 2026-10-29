/**
 * Course planner: the whole road to NEET for one student, from their study track (`src/config/tracks.ts`).
 * Deterministic: same stage, dates and chapters → same plan. Each subject group (Physics, Chemistry, Biology) runs in
 * parallel; its chapters share the learning window in proportion to how often NEET asks them (`neet_profiles.json`),
 * with a floor so rare chapters still get time. The last `revisionDays` before the exam are full revision and mocks.
 */
import { MIN_CHAPTER_DAYS, PRACTICE_MINUTES_PER_QUESTION, REVISION_LEARN_SHARE, TRACKS, examDate, type StudyStage } from "@/config/tracks";
import type { SubjectGroup } from "@/config/neetPattern";

export interface CourseChapter {
  id: string;
  name: string;
  group: SubjectGroup;
  ncertClass: number;
  chapterNo: number;
  /** How much NEET asks this chapter (past questions, recent ones counted more). */
  weight: number;
}

export interface CourseSlot {
  chapterId: string;
  name: string;
  group: SubjectGroup;
  /** First time through (learn) or a second pass (revise). */
  kind: "learn" | "revise";
  start: string;
  end: string;
}

export interface CourseNow {
  group: SubjectGroup;
  current: CourseSlot | null;
  next: CourseSlot | null;
}

export interface CoursePlan {
  stage: StudyStage;
  examDate: string;
  daysLeft: number;
  phase: "learn" | "revision" | "over";
  revisionStart: string;
  /** True when the learning window is too short for every chapter to get its minimum days. */
  compressed: boolean;
  slots: CourseSlot[];
  now: CourseNow[];
  nextMock: string | null;
  mockEveryDays: number;
  daily: { learnMinutes: number; practiceMinutes: number; questions: number };
}

const DAY = 86_400_000;
const toDay = (iso: string) => Math.floor(Date.parse(`${iso}T00:00:00Z`) / DAY);
const toIso = (day: number) => new Date(day * DAY).toISOString().slice(0, 10);

/** Chapter order for the learning phase, with the time factor of each (second passes are shorter). */
export function orderChapters(stage: StudyStage, chapters: CourseChapter[]): { c: CourseChapter; kind: CourseSlot["kind"]; factor: number }[] {
  const t = TRACKS[stage];
  const byBook = (a: CourseChapter, b: CourseChapter) => a.ncertClass - b.ncertClass || a.chapterNo - b.chapterNo || a.id.localeCompare(b.id);
  if (t.order === "weight") {
    return [...chapters].sort((a, b) => b.weight - a.weight || byBook(a, b)).map((c) => ({ c, kind: "revise" as const, factor: t.repeatFactor }));
  }
  const first = t.order === "11-then-12" ? 11 : 12;
  const sorted = [...chapters].sort((a, b) => Number(b.ncertClass === first) - Number(a.ncertClass === first) || byBook(a, b));
  return sorted.map((c) => {
    const second = t.order === "12-then-11" && c.ncertClass !== first; // Class 12 student revising Class 11
    return { c, kind: second ? ("revise" as const) : ("learn" as const), factor: second ? t.repeatFactor : 1 };
  });
}

/** Splits `days` among items by weight, each at least `min` days when there is room. Returns whole-day lengths summing to `days`. */
export function splitDays(weights: number[], days: number, min: number): number[] {
  const n = weights.length;
  if (n === 0) return [];
  if (days <= 0) return weights.map(() => 0);
  const w = weights.map((x) => Math.max(x, 0.0001));
  let share = w;
  if (days >= min * n) {
    // raise small chapters to the floor, then share what is left among the rest by weight
    const fixed = new Set<number>();
    for (let pass = 0; pass < n; pass++) {
      const free = days - fixed.size * min;
      const sumFree = w.reduce((s, x, i) => (fixed.has(i) ? s : s + x), 0);
      let changed = false;
      w.forEach((x, i) => {
        if (!fixed.has(i) && (free * x) / sumFree < min) {
          fixed.add(i);
          changed = true;
        }
      });
      if (!changed) break;
    }
    const free = days - fixed.size * min;
    const sumFree = w.reduce((s, x, i) => (fixed.has(i) ? s : s + x), 0);
    share = w.map((x, i) => (fixed.has(i) ? min : (free * x) / sumFree));
  } else {
    const sum = w.reduce((s, x) => s + x, 0);
    share = w.map((x) => (days * x) / sum);
  }
  // whole days by cumulative rounding, so the lengths always add up to `days`
  const out: number[] = [];
  let cum = 0;
  let prev = 0;
  for (const s of share) {
    cum += s;
    const r = Math.round(cum);
    out.push(r - prev);
    prev = r;
  }
  return out;
}

export function planCourse(x: { stage: StudyStage; examYear: number; start: string; today: string; chapters: CourseChapter[]; dailyHours?: number }): CoursePlan {
  const t = TRACKS[x.stage];
  const exam = Math.floor(examDate(x.examYear).getTime() / DAY);
  const today = toDay(x.today);
  const start = Math.min(toDay(x.start), exam);
  const revisionStart = Math.max(start, exam - t.revisionDays);
  const window = revisionStart - start;
  const groups = [...new Set(x.chapters.map((c) => c.group))];

  const slots: CourseSlot[] = [];
  let compressed = false;
  for (const g of groups) {
    const ordered = orderChapters(x.stage, x.chapters.filter((c) => c.group === g));
    if (window < MIN_CHAPTER_DAYS * ordered.length) compressed = true;
    const lengths = splitDays(ordered.map((o) => o.c.weight * o.factor), window, MIN_CHAPTER_DAYS);
    let d = start;
    ordered.forEach((o, i) => {
      const len = lengths[i];
      if (len <= 0) return; // no room at all: covered in the revision phase
      slots.push({ chapterId: o.c.id, name: o.c.name, group: g, kind: o.kind, start: toIso(d), end: toIso(d + len - 1) });
      d += len;
    });
  }

  const phase: CoursePlan["phase"] = today >= exam ? "over" : today >= revisionStart ? "revision" : "learn";
  const now: CourseNow[] = groups.map((g) => {
    const mine = slots.filter((s) => s.group === g);
    const i = phase === "learn" ? mine.findIndex((s) => toDay(s.end) >= today) : -1;
    return { group: g, current: i >= 0 ? mine[i] : null, next: i >= 0 ? (mine[i + 1] ?? null) : null };
  });

  let nextMock: string | null = null;
  if (phase !== "over") {
    const [from, every] = phase === "learn" ? [start, t.mockEveryDays] : [revisionStart, t.finalMockEveryDays];
    const k = Math.max(1, Math.ceil((today - from) / every));
    const day = from + k * every;
    nextMock = toIso(phase === "learn" && day >= revisionStart ? revisionStart : Math.min(day, exam - 1));
  }

  const minutes = Math.round((x.dailyHours ?? t.dailyHours) * 60);
  const learnShare = phase === "revision" ? Math.min(t.learnShare, REVISION_LEARN_SHARE) : t.learnShare;
  const learnMinutes = Math.round(minutes * learnShare);
  const practiceMinutes = minutes - learnMinutes;

  return {
    stage: x.stage,
    examDate: toIso(exam),
    daysLeft: Math.max(0, exam - today),
    phase,
    revisionStart: toIso(revisionStart),
    compressed,
    slots,
    now,
    nextMock,
    mockEveryDays: phase === "revision" ? t.finalMockEveryDays : t.mockEveryDays,
    daily: { learnMinutes, practiceMinutes, questions: Math.floor(practiceMinutes / PRACTICE_MINUTES_PER_QUESTION) },
  };
}

/** When the course starts: school-aligned for Class 11/12 (the session starts in April, NCERT order), the joining
 * date for a dropper (their year starts when they sign up, never before results in mid-June). */
export function courseStart(stage: StudyStage, examYear: number, joined: string): string {
  if (stage === "class11") return `${examYear - 2}-04-01`;
  if (stage === "class12") return `${examYear - 1}-04-01`;
  const results = `${examYear - 1}-06-15`;
  return joined > results ? joined : results;
}
