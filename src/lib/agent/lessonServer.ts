import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { getSupabaseAdminServer } from "@/lib/supabaseServer";
import { getLLM, llmConfigured, type LLMProvider } from "@/lib/llm";
import { budgetedLLM, callsToday } from "@/lib/llmBudget";
import { fastLLM } from "@/lib/rag/server";
import { flag } from "@/lib/ops";
import { chapterWeight } from "@/lib/course/server";
import { pageAll } from "@/lib/db/pageAll";
import { buildLesson, factCheckRequest, parseFacts, LESSON_PROMPT_VERSION, type LessonContent, type LessonSource } from "@/lib/agents/lesson";
import { layerReady, parseVariants, TEACHING_VERSION, variantsRequest } from "@/lib/agents/teachingLayer";
import { loadJobs } from "@/lib/lessons/jobs";

/**
 * The lesson library (the AI teacher's class content), written at night: the most-asked chapters first and, inside a
 * chapter, the section whose NCERT lines NEET asked most. Every lesson passes the lesson gates (lesson.ts: citations,
 * recomputed numbers, blind solver, strict checker, NEET-level comparison, fact check) or stays a draft that students
 * never see and that is not written again for this prompt version. One lesson per 10-minute run (about 6–12 AI calls),
 * inside its own allowance LESSON_NIGHT_CALLS.
 */
export const DEFAULT_LESSON_NIGHT_CALLS = 60;
const allowance = () => {
  const n = Number(process.env.LESSON_NIGHT_CALLS);
  return Number.isFinite(n) && n >= 0 ? n : DEFAULT_LESSON_NIGHT_CALLS;
};
const PURPOSES = ["lesson", "lesson-check"];
const MAX_CALLS_PER_LESSON = 12;

/** The next section to write: highest-weight chapter with a section left, then its most-asked section. */
async function nextSection(db: SupabaseClient): Promise<{ chapterId: string; sectionId: string } | null> {
  const { data: chapters } = await db.from("chapters").select("id").eq("in_current_syllabus", true);
  const tried = new Set((await pageAll<{ section_id: string }>((f, t) => db.from("lessons").select("section_id").eq("lang", "en").eq("prompt_version", LESSON_PROMPT_VERSION).order("section_id").range(f, t))).map((r) => r.section_id));
  for (const ch of (chapters ?? []).map((c) => c.id as string).sort((a, b) => chapterWeight(b) - chapterWeight(a))) {
    const { data: secs } = await db.from("ncert_sections").select("id, in_current_syllabus").eq("chapter_id", ch);
    const open = (secs ?? []).filter((s) => s.in_current_syllabus !== false && !tried.has(s.id as string)).map((s) => s.id as string);
    if (!open.length) continue;
    const lines = await pageAll<{ section_id: string; asked: number }>((f, t) => db.from("ncert_lines").select("section_id, asked").eq("chapter_id", ch).order("id").range(f, t));
    const asked = new Map<string, number>();
    for (const l of lines) asked.set(l.section_id, (asked.get(l.section_id) ?? 0) + Number(l.asked));
    const best = open.sort((a, b) => (asked.get(b) ?? 0) - (asked.get(a) ?? 0) || a.localeCompare(b))[0];
    return { chapterId: ch, sectionId: best };
  }
  return null;
}

/**
 * The lesson checks run several model calls at once; on a free tier that burst is refused and every check comes back
 * empty. One call at a time, a short pause after a refusal and one retry, and the error is logged.
 */
function oneAtATime(inner: LLMProvider, tag: string): LLMProvider {
  let chain: Promise<unknown> = Promise.resolve();
  const run = async (req: Parameters<LLMProvider["complete"]>[0]) => {
    try {
      return await inner.complete(req);
    } catch (e) {
      console.error(`[lessons] ${tag}:`, (e as Error).message.slice(0, 300));
      await new Promise((r) => setTimeout(r, 4000));
      return inner.complete(req);
    }
  };
  return {
    complete(req) {
      const p = chain.then(() => run(req));
      chain = p.catch(() => undefined);
      return p;
    },
  };
}

export async function runLessonsAtNight(db: SupabaseClient = getSupabaseAdminServer()): Promise<{ section: string | null; status: string; reasons?: string[] }> {
  if (allowance() - (await callsToday(db, PURPOSES)) < MAX_CALLS_PER_LESSON) return { section: null, status: "night allowance used" };
  if (!llmConfigured() || (await flag("ai_saver", db)).on) return { section: null, status: "AI off or saver on" };
  // an approved lesson without its teaching layer comes first (2 calls, and it makes that lesson ready for class)
  const layer = await buildNextTeachingLayer(db).catch((e) => ({ section: null, status: `layer stopped: ${(e as Error).message.slice(0, 120)}` }));
  if (layer.section) return layer;
  const next = await nextSection(db);
  if (!next) return { section: null, status: "all sections written" };
  const job = (await loadJobs(db, next.chapterId, next.sectionId))[0];
  const save = (row: Record<string, unknown>) =>
    db.from("lessons").upsert({ section_id: next.sectionId, chapter_id: next.chapterId, lang: "en", prompt_version: LESSON_PROMPT_VERSION, ...row }, { onConflict: "section_id,lang,prompt_version" });
  if (!job) {
    // no NCERT text for this section: remember it so the next run moves on
    await save({ status: "draft", auto_approved: false, content: {}, checks: { reasons: ["no NCERT passage or examples"] } });
    return { section: next.sectionId, status: "skipped" };
  }
  try {
    const b = await buildLesson(job.input, { writer: oneAtATime(budgetedLLM("lesson", db, getLLM()), "writer"), checker: oneAtATime(fastLLM("lesson-check"), "checker") });
    // checks that could not run (AI busy) are not the lesson's fault: try the section again later instead of filing it
    const noVerdict = (r: string) => /gave no (verdict|answer)/.test(r);
    if (!b.approve && b.checks.reasons.length > 0 && b.checks.reasons.filter((r) => !noVerdict(r)).length <= 1 && b.checks.reasons.some(noVerdict)) {
      return { section: next.sectionId, status: "checks did not run; will retry", reasons: b.checks.reasons.slice(0, 3) };
    }
    await save({ status: b.approve ? "approved" : "draft", auto_approved: b.approve, content: b.content ?? {}, sources: b.sources, checks: b.checks, model: b.model });
    return { section: next.sectionId, status: b.approve ? "approved" : "draft", reasons: b.approve ? undefined : b.checks.reasons.slice(0, 5) };
  } catch (e) {
    // busy or out of quota: nothing saved, the section is tried again on a later run
    return { section: next.sectionId, status: `stopped: ${(e as Error).message.slice(0, 120)}` };
  }
}

/** The teaching layer (teachingLayer.ts) for the next approved lesson that has none: 1 writer call + 1 fact check. */
export async function buildNextTeachingLayer(db: SupabaseClient = getSupabaseAdminServer()): Promise<{ section: string | null; status: string }> {
  const { data: lessons } = await db.from("lessons").select("id, section_id, content, sources").eq("status", "approved").eq("lang", "en").is("withdrawn_at", null).limit(500);
  const { data: done } = await db.from("lesson_teaching").select("lesson_id").eq("version", TEACHING_VERSION);
  const have = new Set((done ?? []).map((d) => d.lesson_id as string));
  const l = (lessons ?? []).find((x) => !have.has(x.id as string));
  if (!l) return { section: null, status: "all layers written" };
  const content = l.content as LessonContent;
  const sources = l.sources as LessonSource[];
  const { data: sec } = await db.from("ncert_sections").select("section_no, title_en").eq("id", l.section_id).maybeSingle();
  const writer = budgetedLLM("lesson", db, getLLM());
  const checker = fastLLM("lesson-check");
  const reply = await writer.complete(variantsRequest(`${sec?.section_no ?? ""} ${sec?.title_en ?? ""}`.trim(), content.idea, sources));
  const drafts = parseVariants(reply.text, content.idea.length, sources);
  const verdicts = drafts.length ? parseFacts((await checker.complete(factCheckRequest(sources, drafts))).text, drafts.length) : [];
  const kept = drafts.filter((_, i) => verdicts[i]?.ok === true);
  const ok = layerReady(kept, content.idea.length);
  await db.from("lesson_teaching").upsert(
    { lesson_id: l.id, version: TEACHING_VERSION, status: ok ? "approved" : "failed", variants: ok ? kept : null, why: ok ? null : `${kept.length} of ${drafts.length} variants passed`, model: reply.model ?? null },
    { onConflict: "lesson_id" },
  );
  return { section: l.section_id as string, status: ok ? `teaching layer approved (${kept.length} variants)` : "teaching layer failed" };
}
