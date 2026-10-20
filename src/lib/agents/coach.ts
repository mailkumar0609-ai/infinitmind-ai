/**
 * Coach agent — turns a MarkingResult into feedback the student can act on:
 *  1. classify each wrong answer into a MistakeType (rules first, LLM only to explain)
 *  2. explanation for each wrong answer with its NCERT reference (cached per question)
 *  3. update concept mastery
 *  4. a 7-day plan weighted by forecast probability × student weakness
 */

import type { MarkingResult, MistakeType } from "@/lib/types";

export interface MistakeDiagnosis {
  questionId: string;
  mistake: MistakeType;
  reason: string;
}

export interface StudyPlanDay {
  day: number; // 1–7
  conceptIds: string[];
  practiceQuestions: number;
  note: string;
}

export interface CoachReport {
  attemptId: string;
  topConceptsToFix: string[];
  diagnoses: MistakeDiagnosis[];
  plan: StudyPlanDay[];
}

export async function buildCoachReport(
  _attemptId: string,
  _result: MarkingResult,
): Promise<CoachReport> {
  // TODO(Phase 1): rule-based diagnosis from time taken, confidence and concept history;
  // cached LLM explanations; plan from forecasts × concept_mastery.
  throw new Error("buildCoachReport is not implemented yet");
}
