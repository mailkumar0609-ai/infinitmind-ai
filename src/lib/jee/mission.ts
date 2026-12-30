/**
 * The JEE daily mission: what a JEE student does today. Pure and deterministic (no AI): official JEE Main questions,
 * weighted by how often a chapter is asked and what the student still gets wrong, plus their own due mistakes.
 */
import type { SubjectId } from "@/config/neetPattern";
import { addDays, type MissionKind, type PastMission, type Reason } from "@/lib/agents/studyAgent";
import type { PoolQuestion, Rng } from "@/lib/agents/testBuilder";
import { chapterPriority, type ChapterStat } from "./progress";

export const JEE_MISSION_SIZE = 15;
/** Most due mistakes in a normal day, and in a review day. */
const REVIEW_NORMAL = 4;
const REVIEW_DAY = 10;
const MOCK_EVERY_DAYS = 7;
/** In the last weeks before a session a full paper comes more often; in the last two days none. */
const MOCK_EVERY_NEAR = 4;
const NEAR_DAYS = 30;
const MISSIONS_BEFORE_MOCK = 4;
/** A chapter led on one of these last days is not led again today. */
const REST_DAYS = 2;

export interface JeeMissionInput {
  today: string;
  subjects: SubjectId[];
  stats: ChapterStat[];
  /** The student's due mistakes, most forgotten first. */
  due: string[];
  /** Newest first. */
  missions: PastMission[];
  /** Submitted JEE tests so far. */
  tests: number;
  /** Day of the last full JEE Main paper; null = none yet. */
  lastFullPaper: string | null;
  /** Days to the next JEE Main session; null = unknown. */
  daysToExam: number | null;
}

export interface JeeMissionDecision {
  kind: MissionKind;
  focus: ChapterStat[];
  reviewIds: string[];
  size: number;
  reasons: Reason[];
}

const dayGap = (from: string, to: string) => Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000);

export function decideJeeMission(x: JeeMissionInput): JeeMissionDecision {
  const rested = new Set(x.missions.filter((m) => m.date < x.today && m.date >= addDays(x.today, -REST_DAYS)).flatMap((m) => m.focusIds));
  const focus = x.subjects.flatMap((s) => {
    const ranked = x.stats.filter((c) => c.subject === s).sort((a, b) => chapterPriority(b) - chapterPriority(a) || a.id.localeCompare(b.id));
    const pick = ranked.find((c) => !rested.has(c.id)) ?? ranked[0];
    return pick ? [pick] : [];
  });
  if (x.tests === 0) return { kind: "warmup", focus, reviewIds: [], size: JEE_MISSION_SIZE, reasons: [{ key: "rsJeeWarmup" }] };

  const near = x.daysToExam !== null && x.daysToExam <= NEAR_DAYS;
  const every = near ? MOCK_EVERY_NEAR : MOCK_EVERY_DAYS;
  const since = x.missions.filter((m) => m.status === "done" && (!x.lastFullPaper || m.date > x.lastFullPaper)).length;
  const restDay = x.daysToExam !== null && x.daysToExam <= 2;
  if (!restDay && (x.lastFullPaper ? dayGap(x.lastFullPaper, x.today) >= every : since >= MISSIONS_BEFORE_MOCK) && since >= Math.min(MISSIONS_BEFORE_MOCK, every - 1)) {
    return { kind: "mock", focus: [], reviewIds: [], size: 75, reasons: [{ key: near ? "rsJeeMockNear" : "rsJeeMock", vars: { d: x.daysToExam ?? 0 } }] };
  }

  const reviewedLately = x.missions.some((m) => m.kind === "review" && m.date >= addDays(x.today, -3) && m.date < x.today);
  const review = x.due.length >= REVIEW_DAY && !reviewedLately;
  const reviewIds = x.due.slice(0, review ? REVIEW_DAY : REVIEW_NORMAL);
  const reasons: Reason[] = [];
  if (reviewIds.length) reasons.push({ key: "rsReview", vars: { n: reviewIds.length } });
  for (const c of focus) {
    reasons.push(c.accuracy !== null && c.seen >= 3 ? { key: "rsJeeWeak", vars: { name: c.name, p: Math.round(c.accuracy * 100), n: c.available } } : { key: "rsJeeOften", vars: { name: c.name, n: c.available } });
  }
  return { kind: review ? "review" : "focus", focus, reviewIds, size: JEE_MISSION_SIZE, reasons };
}

/** The mission's questions in paper order: due mistakes, then the focus chapters in equal parts, new questions first. */
export function jeeMissionQuestions(d: JeeMissionDecision, pool: PoolQuestion[], subjects: SubjectId[], rng: Rng = Math.random): string[] {
  const picked = new Set(d.reviewIds);
  const queues = d.focus.map((c) =>
    pool
      .filter((q) => q.chapterId === c.id && !picked.has(q.id))
      .map((q) => ({ q, r: (q.seen ? 1 : 0) + rng() }))
      .sort((a, b) => a.r - b.r)
      .map((x) => x.q.id),
  );
  for (let i = 0; picked.size < d.size && queues.some((q) => q.length > i); i++) {
    for (const q of queues) if (q[i] && picked.size < d.size) picked.add(q[i]);
  }
  const at = new Map(pool.map((q) => [q.id, q]));
  const rank = (id: string) => {
    const q = at.get(id);
    return q ? subjects.indexOf(q.subject) * 2 + (q.numeric ? 1 : 0) : 99;
  };
  return [...picked].sort((a, b) => rank(a) - rank(b));
}
