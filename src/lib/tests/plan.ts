import "server-only";
import { getSupabaseServer } from "@/lib/supabaseServer";
import { weeklyPlan, type ConceptInfo, type MasteryState, type PlanDay, type PlanItem } from "@/lib/agents/coach";
import type { Lang } from "@/lib/i18n";
import { activeModels, modelVersions } from "@/lib/models";

/** Older Biology concept models, used only while the active Biology model has no rows yet. */
const FORECAST_MODELS = ["s7-recency-v3", "s7-recency-v2", "s7-recency-v1"];
export const TARGET_YEAR = 2027;

export interface WeakConcept {
  conceptId: string;
  name: string;
  chapterId: string;
  chapterName: string;
  mastery: number;
  attempts: number;
  probability: number;
}

export interface PlanDayView {
  day: number;
  kind: PlanDay["kind"];
  items: (PlanItem & { chapterName: string })[];
}

export interface PlanData {
  days: PlanDayView[];
  weakest: WeakConcept[];
  hasHistory: boolean;
}

/** The signed-in student's 7-day plan and weakest concepts. Reads AS the student (own mastery only). */
export async function getPlan(lang: Lang): Promise<PlanData> {
  const supabase = await getSupabaseServer();
  const models = await activeModels(supabase);
  const versions = modelVersions(models, "concept"); // Physics, Chemistry, Biology
  const [{ data: concepts }, { data: chapters }, { data: mastery }, { data: forecasts }] = await Promise.all([
    supabase.from("concepts").select("id, chapter_id, name_en, name_hi").eq("in_current_syllabus", true),
    supabase.from("chapters").select("id, name_en, name_hi, in_current_syllabus"),
    supabase.from("concept_mastery").select("concept_id, mastery, attempts_count"),
    supabase
      .from("forecasts")
      .select("model_version, concept_id, probability")
      .eq("target_year", models.concept.targetYear)
      .in("model_version", [...new Set([...versions, ...FORECAST_MODELS])])
      .limit(5000),
  ]);
  const has = (v: string) => (forecasts ?? []).some((f) => f.model_version === v);
  const bio = [models.concept.model, ...FORECAST_MODELS].find(has);
  const use = new Set([...versions.filter(has), ...(bio ? [bio] : [])]);
  // Concept ids are unique across subjects, so one map holds every subject's probabilities.
  const prob = new Map((forecasts ?? []).filter((f) => use.has(f.model_version as string)).map((f) => [f.concept_id as string, Number(f.probability)]));
  const chapterName = new Map((chapters ?? []).map((c) => [c.id as string, ((lang === "hi" && c.name_hi) || c.name_en) as string]));
  const liveChapters = new Set((chapters ?? []).filter((c) => c.in_current_syllabus).map((c) => c.id as string));
  const m = new Map<string, MasteryState>(
    (mastery ?? []).map((r) => [r.concept_id as string, { mastery: Number(r.mastery), attempts: Number(r.attempts_count) }]),
  );

  const infos: ConceptInfo[] = (concepts ?? [])
    .filter((c) => liveChapters.has(c.chapter_id as string))
    .map((c) => ({
      id: c.id as string,
      chapterId: c.chapter_id as string,
      name: ((lang === "hi" && c.name_hi) || c.name_en) as string,
      probability: prob.get(c.id as string) ?? 0,
    }));
  const info = new Map(infos.map((c) => [c.id, c]));

  const days: PlanDayView[] = weeklyPlan(infos, m).map((d) => ({
    ...d,
    items: d.items.map((i) => ({ ...i, chapterName: chapterName.get(i.chapterId) ?? i.chapterId })),
  }));
  const weakest = [...m]
    .filter(([id, s]) => info.has(id) && s.attempts > 0)
    .map(([id, s]) => {
      const c = info.get(id)!;
      return {
        conceptId: id,
        name: c.name,
        chapterId: c.chapterId,
        chapterName: chapterName.get(c.chapterId) ?? c.chapterId,
        mastery: s.mastery,
        attempts: s.attempts,
        probability: c.probability,
      };
    })
    .sort((a, b) => a.mastery - b.mastery || b.probability - a.probability)
    .slice(0, 10);
  return { days, weakest, hasHistory: m.size > 0 };
}
