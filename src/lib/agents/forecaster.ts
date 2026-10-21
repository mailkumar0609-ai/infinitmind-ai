/**
 * Forecaster agent — ranks concepts by probability of appearing in the next NEET paper.
 *
 * The model lives in Python (scripts/forecast/s7_models.py), runs offline after each new paper
 * is tagged, and writes rows to the `forecasts` table. This module only READS those rows.
 *
 * Concept model: `s7-recency-v3` — recency-weighted frequency (half-life 8 years) with isotonic calibration,
 * trained on 1988–2026 papers, NCERT-deleted sub-topics excluded. It beat the
 * hierarchical, hazard (Poisson GLM), LightGBM and ensemble models on the rolling backtest
 * (validation 2016–2020, test 2021–2025, untouched holdout 2026). See docs/LOG.md.
 *
 * Study plan: `sec-recency-v1` (table `section_forecasts`) ranks the 379 current NCERT sections by expected
 * questions per 1,000 words. Backtest 2021–2026: reading the top 50% of NCERT words in this order covered 69% of a
 * paper (random order 46%); the top 75% covered 85% (random 69%).
 *
 * Wording rule (CLAUDE.md #9): present these as "high-probability topics", never "questions that will come".
 */

import type { SupabaseClient } from "@supabase/supabase-js";
import type { SubjectId } from "@/config/neetPattern";
import { getSupabase } from "@/lib/supabase";

export interface ConceptForecast {
  conceptId: string;
  conceptName: string;
  subject: SubjectId;
  chapterId: string;
  chapterName: string;
  /** Calibrated probability (0–1) that the concept gets at least one question in the target year's paper. */
  probability: number;
  /** Expected number of questions from this concept in a 90-question Biology paper. */
  expectedQuestions: number;
  modelVersion: string;
  targetYear: number;
}

export interface ForecastQuery {
  targetYear: number;
  subjects?: SubjectId[];
  limit?: number;
  /** Pin a model version; default is the most recently written one for the target year. */
  modelVersion?: string;
}

/** Row shape returned by the `forecasts` select below. */
export interface ForecastRow {
  concept_id: string;
  probability: number;
  expected_questions: number | null;
  model_version: string;
  target_year: number;
  concepts: { name_en: string; chapter_id: string; chapters: { name_en: string; subject_id: string } | null } | null;
}

/** Map DB rows to forecasts: filter by subject, sort by expected questions then probability, apply limit. */
export function toForecasts(rows: ForecastRow[], query: ForecastQuery): ConceptForecast[] {
  const subjects = query.subjects ? new Set<string>(query.subjects) : null;
  const out: ConceptForecast[] = [];
  for (const r of rows) {
    const ch = r.concepts?.chapters;
    if (!r.concepts || !ch) continue;
    if (subjects && !subjects.has(ch.subject_id)) continue;
    out.push({
      conceptId: r.concept_id,
      conceptName: r.concepts.name_en,
      subject: ch.subject_id as SubjectId,
      chapterId: r.concepts.chapter_id,
      chapterName: ch.name_en,
      probability: r.probability,
      expectedQuestions: r.expected_questions ?? 0,
      modelVersion: r.model_version,
      targetYear: r.target_year,
    });
  }
  out.sort(
    (a, b) =>
      b.expectedQuestions - a.expectedQuestions || b.probability - a.probability || a.conceptId.localeCompare(b.conceptId),
  );
  return query.limit !== undefined ? out.slice(0, query.limit) : out;
}

export async function getForecast(query: ForecastQuery, client: SupabaseClient = getSupabase()): Promise<ConceptForecast[]> {
  let version = query.modelVersion;
  if (!version) {
    const latest = await client
      .from("forecasts")
      .select("model_version")
      .eq("target_year", query.targetYear)
      .order("created_at", { ascending: false })
      .limit(1);
    if (latest.error) throw new Error(`forecasts: ${latest.error.message}`);
    if (!latest.data?.length) return [];
    version = latest.data[0].model_version as string;
  }
  const { data, error } = await client
    .from("forecasts")
    .select(
      "concept_id, probability, expected_questions, model_version, target_year, concepts(name_en, chapter_id, chapters(name_en, subject_id))",
    )
    .eq("target_year", query.targetYear)
    .eq("model_version", version);
  if (error) throw new Error(`forecasts: ${error.message}`);
  return toForecasts((data ?? []) as unknown as ForecastRow[], query);
}

export interface StudyPlanItem {
  studyRank: number;
  sectionId: string;
  sectionNo: string;
  sectionTitle: string;
  chapterId: string;
  chapterName: string;
  subject: SubjectId;
  words: number;
  /** P(at least one question from this section). A section with no past questions shows 0 — "rarely asked", not "never". */
  probability: number;
  expectedQuestions: number;
  questionsPer1000Words: number;
  /** Share of all current NCERT Biology words read once this section is done (0–1). */
  cumulativeWordShare: number;
  modelVersion: string;
  targetYear: number;
}

export interface StudyPlanQuery {
  targetYear: number;
  /** Stop once this share of NCERT words is covered (e.g. 0.5); default: the whole plan. */
  wordBudget?: number;
  subjects?: SubjectId[];
  modelVersion?: string;
}

export interface StudyPlanRow {
  study_rank: number;
  section_id: string;
  probability: number;
  expected_questions: number;
  questions_per_1000_words: number;
  cumulative_word_share: number;
  model_version: string;
  target_year: number;
  ncert_sections: {
    section_no: string;
    title_en: string;
    word_count: number;
    chapter_id: string;
    chapters: { name_en: string; subject_id: string } | null;
  } | null;
}

/** Map DB rows to a study plan in study order; apply the word budget (the section that crosses it is kept). */
export function toStudyPlan(rows: StudyPlanRow[], query: StudyPlanQuery): StudyPlanItem[] {
  const subjects = query.subjects ? new Set<string>(query.subjects) : null;
  const out: StudyPlanItem[] = [];
  for (const r of [...rows].sort((a, b) => a.study_rank - b.study_rank)) {
    const sec = r.ncert_sections;
    const ch = sec?.chapters;
    if (!sec || !ch) continue;
    if (query.wordBudget !== undefined && out.length > 0 && out[out.length - 1].cumulativeWordShare >= query.wordBudget) break;
    if (subjects && !subjects.has(ch.subject_id)) continue;
    out.push({
      studyRank: r.study_rank,
      sectionId: r.section_id,
      sectionNo: sec.section_no,
      sectionTitle: sec.title_en,
      chapterId: sec.chapter_id,
      chapterName: ch.name_en,
      subject: ch.subject_id as SubjectId,
      words: sec.word_count,
      probability: r.probability,
      expectedQuestions: r.expected_questions,
      questionsPer1000Words: r.questions_per_1000_words,
      cumulativeWordShare: r.cumulative_word_share,
      modelVersion: r.model_version,
      targetYear: r.target_year,
    });
  }
  return out;
}

export async function getStudyPlan(query: StudyPlanQuery, client: SupabaseClient = getSupabase()): Promise<StudyPlanItem[]> {
  let version = query.modelVersion;
  if (!version) {
    const latest = await client
      .from("section_forecasts")
      .select("model_version")
      .eq("target_year", query.targetYear)
      .order("created_at", { ascending: false })
      .limit(1);
    if (latest.error) throw new Error(`section_forecasts: ${latest.error.message}`);
    if (!latest.data?.length) return [];
    version = latest.data[0].model_version as string;
  }
  const { data, error } = await client
    .from("section_forecasts")
    .select(
      "study_rank, section_id, probability, expected_questions, questions_per_1000_words, cumulative_word_share, model_version, target_year, ncert_sections(section_no, title_en, word_count, chapter_id, chapters(name_en, subject_id))",
    )
    .eq("target_year", query.targetYear)
    .eq("model_version", version)
    .order("study_rank");
  if (error) throw new Error(`section_forecasts: ${error.message}`);
  return toStudyPlan((data ?? []) as unknown as StudyPlanRow[], query);
}
