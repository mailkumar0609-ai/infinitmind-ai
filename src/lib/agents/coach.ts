/**
 * Coach agent — turns a MarkingResult into feedback the student can act on. Deterministic rules only
 * (no LLM): same inputs, same advice. Written explanations per question (LLM, cached) come later.
 *
 *  1. diagnoseMistakes: why marks were lost, per question
 *     - guessing-loss : wrong after less than GUESS_SECONDS on the question
 *     - careless      : wrong on a concept the student had already mastered (mastery ≥ CARELESS_MASTERY)
 *     - concept-gap   : any other wrong answer
 *     - time-pressure : left blank at the end of a test that ran out of time
 *  2. updateMastery: per concept, mastery moves towards 1 after a correct answer and towards 0 after a wrong one,
 *     weighted by the question→concept weight; big steps while there is little evidence, smaller later.
 *     Answers given in under GUESS_SECONDS count only GUESS_WEIGHT as much (a quick click says little about
 *     what the student knows, right or wrong), and do not count as a full attempt.
 *  3. weeklyPlan: 6 study days of the two highest-priority concepts each (2027 forecast probability ×
 *     (1 − mastery), at most 2 concepts per chapter), then a full mock on day 7.
 * Forecast wording follows CLAUDE.md rule 9: "high-probability topics", never "questions that will come".
 */
import type { MarkingResult, MistakeType } from "@/lib/types";

export const GUESS_SECONDS = 15;
export const CARELESS_MASTERY = 0.7;
export const DEFAULT_MASTERY = 0.3; // concept_mastery.mastery default
export const TIME_PRESSURE_TAIL = 0.25; // last quarter of the paper
export const COACH_VERSION = "coach-v1";
export const GUESS_WEIGHT = 0.25;

export interface MistakeDiagnosis {
  questionId: string;
  type: MistakeType;
  /** Marks this question cost compared with a correct answer. */
  marksLost: number;
}

export interface DiagnosisSummary {
  type: MistakeType;
  count: number;
  marksLost: number;
}

export interface CoachReport {
  version: string;
  diagnoses: MistakeDiagnosis[];
  summary: DiagnosisSummary[];
  masteryApplied: boolean;
  conceptChanges: { conceptId: string; before: number; after: number }[];
}

export interface QuestionConcept {
  questionId: string;
  conceptId: string;
  weight: number;
}

export interface MasteryState {
  mastery: number;
  attempts: number;
}

/** Main concept of each question (highest weight; ties by id). */
export function mainConcepts(links: QuestionConcept[]): Map<string, string> {
  const best = new Map<string, QuestionConcept>();
  for (const l of links) {
    const b = best.get(l.questionId);
    if (!b || l.weight > b.weight || (l.weight === b.weight && l.conceptId < b.conceptId)) best.set(l.questionId, l);
  }
  return new Map([...best].map(([q, l]) => [q, l.conceptId]));
}

export function diagnoseMistakes(
  result: MarkingResult,
  opts: {
    correctMarks: number;
    wrongMarks: number;
    timedOut: boolean;
    conceptOf: Map<string, string>;
    priorMastery: Map<string, MasteryState>;
  },
): MistakeDiagnosis[] {
  const out: MistakeDiagnosis[] = [];
  const n = result.questions.length;
  const tailStart = Math.floor(n * (1 - TIME_PRESSURE_TAIL));
  result.questions.forEach((q, i) => {
    if (q.outcome === "wrong") {
      const concept = opts.conceptOf.get(q.questionId);
      const prior = concept ? opts.priorMastery.get(concept) : undefined;
      let type: MistakeType = "concept-gap";
      if (q.timeTakenSec !== null && q.timeTakenSec < GUESS_SECONDS) type = "guessing-loss";
      else if (prior && prior.attempts > 0 && prior.mastery >= CARELESS_MASTERY) type = "careless";
      out.push({ questionId: q.questionId, type, marksLost: opts.correctMarks - opts.wrongMarks });
    } else if (q.outcome === "unattempted" && opts.timedOut && i >= tailStart) {
      out.push({ questionId: q.questionId, type: "time-pressure", marksLost: opts.correctMarks });
    }
  });
  return out;
}

export function summarize(diagnoses: MistakeDiagnosis[]): DiagnosisSummary[] {
  const order: MistakeType[] = ["concept-gap", "careless", "guessing-loss", "time-pressure", "calculation"];
  const acc = new Map<MistakeType, DiagnosisSummary>();
  for (const d of diagnoses) {
    const s = acc.get(d.type) ?? { type: d.type, count: 0, marksLost: 0 };
    s.count++;
    s.marksLost += d.marksLost;
    acc.set(d.type, s);
  }
  return order.filter((t) => acc.has(t)).map((t) => acc.get(t)!);
}

/** Step size: large while a concept has little evidence, never below 0.1. */
export const learningRate = (attempts: number) => Math.max(0.1, 0.4 / (1 + 0.2 * attempts));

const round3 = (x: number) => Math.round(x * 1000) / 1000;

export function updateMastery(
  result: MarkingResult,
  links: QuestionConcept[],
  prior: Map<string, MasteryState>,
): Map<string, MasteryState> {
  const next = new Map([...prior].map(([k, v]) => [k, { ...v }]));
  const byQuestion = new Map<string, QuestionConcept[]>();
  for (const l of links) byQuestion.set(l.questionId, [...(byQuestion.get(l.questionId) ?? []), l]);
  for (const q of result.questions) {
    if (q.outcome !== "correct" && q.outcome !== "wrong") continue; // blanks, bonus, ungraded, excluded: no evidence
    const target = q.outcome === "correct" ? 1 : 0;
    const guess = q.timeTakenSec !== null && q.timeTakenSec < GUESS_SECONDS;
    const evidence = guess ? GUESS_WEIGHT : 1;
    for (const l of byQuestion.get(q.questionId) ?? []) {
      const s = next.get(l.conceptId) ?? { mastery: DEFAULT_MASTERY, attempts: 0 };
      const step = learningRate(s.attempts) * Math.min(1, Math.max(0, l.weight)) * evidence;
      // attempts counts real evidence: a quick guess adds nothing, so the next real answer still moves strength a lot
      next.set(l.conceptId, {
        mastery: round3(Math.min(1, Math.max(0, s.mastery + step * (target - s.mastery)))),
        attempts: s.attempts + (guess ? 0 : 1),
      });
    }
  }
  return next;
}

export interface ConceptInfo {
  id: string;
  chapterId: string;
  name: string;
  /** P(at least one question in 2027), from the forecast; 0 if not forecast. */
  probability: number;
}

export interface PlanItem {
  conceptId: string;
  chapterId: string;
  name: string;
  mastery: number;
  probability: number;
  priority: number;
}

export interface PlanDay {
  day: number;
  kind: "study" | "mock";
  items: PlanItem[];
}

export function weeklyPlan(concepts: ConceptInfo[], mastery: Map<string, MasteryState>, perDay = 2, studyDays = 6): PlanDay[] {
  const ranked = concepts
    .map((c) => {
      const m = mastery.get(c.id)?.mastery ?? DEFAULT_MASTERY;
      return { conceptId: c.id, chapterId: c.chapterId, name: c.name, mastery: m, probability: c.probability, priority: round3(c.probability * (1 - m)) };
    })
    .filter((x) => x.priority > 0)
    .sort((a, b) => b.priority - a.priority || a.conceptId.localeCompare(b.conceptId));
  const perChapter = new Map<string, number>();
  const picked: PlanItem[] = [];
  for (const x of ranked) {
    if (picked.length >= perDay * studyDays) break;
    if ((perChapter.get(x.chapterId) ?? 0) >= 2) continue;
    perChapter.set(x.chapterId, (perChapter.get(x.chapterId) ?? 0) + 1);
    picked.push(x);
  }
  const days: PlanDay[] = [];
  for (let d = 0; d < studyDays; d++) {
    const items = picked.slice(d * perDay, d * perDay + perDay);
    if (items.length) days.push({ day: d + 1, kind: "study", items });
  }
  days.push({ day: days.length + 1, kind: "mock", items: [] });
  return days;
}

/** Everything the Coach stores on the attempt (attempts.coach_report). */
export function buildCoachReport(
  result: MarkingResult,
  links: QuestionConcept[],
  prior: Map<string, MasteryState>,
  opts: { correctMarks: number; wrongMarks: number; timedOut: boolean; applyMastery: boolean },
): { report: CoachReport; mastery: Map<string, MasteryState> } {
  const diagnoses = diagnoseMistakes(result, { ...opts, conceptOf: mainConcepts(links), priorMastery: prior });
  const mastery = opts.applyMastery ? updateMastery(result, links, prior) : prior;
  const conceptChanges = opts.applyMastery
    ? [...mastery]
        .filter(([k, v]) => (prior.get(k)?.mastery ?? DEFAULT_MASTERY) !== v.mastery || !prior.has(k))
        .map(([k, v]) => ({ conceptId: k, before: prior.get(k)?.mastery ?? DEFAULT_MASTERY, after: v.mastery }))
        .sort((a, b) => a.conceptId.localeCompare(b.conceptId))
    : [];
  return {
    report: { version: COACH_VERSION, diagnoses, summary: summarize(diagnoses), masteryApplied: opts.applyMastery, conceptChanges },
    mastery,
  };
}
