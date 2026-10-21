import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * Which forecast models the app uses (table active_models, migration 0018). The data pipeline promotes a new model
 * there only after it beats the current one on past papers (scripts/pipeline/run_pipeline.py), so pages and agents
 * pick it up without a code change. Defaults are used when the table cannot be read.
 */
export type ModelKind = "concept" | "section" | "line";
export interface ActiveModel {
  model: string;
  targetYear: number;
}
export type ActiveModels = Record<ModelKind, ActiveModel>;

export const DEFAULT_MODELS: ActiveModels = {
  concept: { model: "s7-recency-v3", targetYear: 2027 },
  section: { model: "sec-recency-v1", targetYear: 2027 },
  line: { model: "line-mix-v1", targetYear: 2027 },
};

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
