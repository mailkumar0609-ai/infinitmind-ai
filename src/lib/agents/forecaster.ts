/**
 * Forecaster agent — ranks concepts by probability of appearing in the next NEET paper.
 *
 * The real model lives in Python (scripts/forecast/), runs offline once a week,
 * and writes rows to the `forecasts` table. This module only READS those rows.
 *
 * Planned model stack (see docs/PLAN.md → Prediction engine):
 *   frequency baseline → Bayesian hierarchical → hazard ("due" topics) → LightGBM → ensemble + calibration
 */

import type { SubjectId } from "@/config/neetPattern";

export interface ConceptForecast {
  conceptId: string;
  subject: SubjectId;
  chapterId: string;
  /** Calibrated probability (0–1) that the concept appears in the target year's paper. */
  probability: number;
  /** Expected number of questions from this concept. */
  expectedQuestions: number;
  modelVersion: string;
  targetYear: number;
}

export interface ForecastQuery {
  targetYear: number;
  subjects?: SubjectId[];
  limit?: number;
}

export async function getForecast(_query: ForecastQuery): Promise<ConceptForecast[]> {
  // TODO(Phase 0): read the latest model_version rows from `forecasts`, sorted by probability.
  throw new Error("getForecast is not implemented yet");
}
