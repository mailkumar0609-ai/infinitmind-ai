import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { GROUPS, type SubjectGroup } from "@/config/neetPattern";

/**
 * Which forecast models the app uses (table active_models, migrations 0018 and 0022). The data pipeline promotes a
 * new model there only after it beats the current one on past papers (scripts/pipeline/run_pipeline.py), so pages
 * and agents pick it up without a code change. Defaults are used when the table cannot be read.
 *
 * Each subject group has its own models: kind "concept" / "section" / "line" / "paragraph" is Biology (Botany + Zoology), and
 * "concept_physics", "line_chemistry", … are Physics and Chemistry. Model versions are unique across subjects
 * (the Physics/Chemistry ones end in "-physics" / "-chemistry"), so forecast rows of all subjects can be read with
 * one `model_version in (…)` filter (modelVersions).
 */
export type ForecastKind = "concept" | "section" | "line" | "paragraph";
export type ModelKind = ForecastKind | `${ForecastKind}_physics` | `${ForecastKind}_chemistry`;
export interface ActiveModel {
  model: string;
  targetYear: number;
}
export type ActiveModels = Record<ModelKind, ActiveModel>;

const BASE: Record<ForecastKind, string> = {
  concept: "s7-recency-v3",
  section: "sec-recency-v1",
  line: "line-mix-2-0.25-1-book0.05",
  paragraph: "para-hot-v1-biology", // hot paragraphs (migration 0023): every subject's version ends in its name
};

export const DEFAULT_MODELS: ActiveModels = {
  concept: { model: BASE.concept, targetYear: 2027 },
  section: { model: BASE.section, targetYear: 2027 },
  line: { model: BASE.line, targetYear: 2027 },
  paragraph: { model: BASE.paragraph, targetYear: 2027 },
  concept_physics: { model: `${BASE.concept}-physics`, targetYear: 2027 },
  section_physics: { model: `${BASE.section}-physics`, targetYear: 2027 },
  line_physics: { model: "line-setter-v1-physics", targetYear: 2027 },
  paragraph_physics: { model: "para-hot-v1-physics", targetYear: 2027 },
  concept_chemistry: { model: `${BASE.concept}-chemistry`, targetYear: 2027 },
  section_chemistry: { model: `${BASE.section}-chemistry`, targetYear: 2027 },
  line_chemistry: { model: "line-mix-1-0.25-0.25-book0.1-chemistry", targetYear: 2027 },
  paragraph_chemistry: { model: "para-hot-v1-chemistry", targetYear: 2027 },
};

/** The active_models kind of a forecast kind for one subject group. */
export const kindFor = (kind: ForecastKind, group: SubjectGroup): ModelKind =>
  group === "biology" ? kind : (`${kind}_${group}` as ModelKind);

/** The active model of each subject group for one kind of forecast, in paper order. */
export function modelsFor(models: ActiveModels, kind: ForecastKind): (ActiveModel & { group: SubjectGroup })[] {
  return GROUPS.map((group) => ({ group, ...models[kindFor(kind, group)] }));
}

/** Model versions of every subject group for one kind of forecast, for `.in("model_version", …)`. */
export const modelVersions = (models: ActiveModels, kind: ForecastKind): string[] => modelsFor(models, kind).map((m) => m.model);

/** The target year of a kind of forecast (the Biology one; the pipeline gates all subjects on the same next exam). */
export const targetYearOf = (models: ActiveModels, kind: ForecastKind): number => models[kind].targetYear;

const TTL_MS = 5 * 60_000;
let cached: { at: number; value: ActiveModels } | null = null;

export async function activeModels(db: SupabaseClient): Promise<ActiveModels> {
  if (cached && Date.now() - cached.at < TTL_MS) return cached.value;
  const { data, error } = await db.from("active_models").select("kind, model_version, target_year");
  if (error || !data) return DEFAULT_MODELS;
  const value: ActiveModels = { ...DEFAULT_MODELS };
  for (const r of data as { kind: ModelKind; model_version: string; target_year: number }[]) {
    if (r.kind in value) value[r.kind] = { model: r.model_version, targetYear: r.target_year };
  }
  cached = { at: Date.now(), value };
  return value;
}
