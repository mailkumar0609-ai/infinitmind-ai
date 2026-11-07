import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { getSupabaseAdminServer } from "@/lib/supabaseServer";
import { getLLM, llmConfigured } from "@/lib/llm";
import { budgetedLLM, callsToday } from "@/lib/llmBudget";
import { fastLLM } from "@/lib/rag/server";
import { flag } from "@/lib/ops";
import { chapterWeight } from "@/lib/course/server";
import { pageAll } from "@/lib/db/pageAll";
import { buildLesson, LESSON_PROMPT_VERSION } from "@/lib/agents/lesson";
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

export async function runLessonsAtNight(db: SupabaseClient = getSupabaseAdminServer()): Promise<{ section: string | null; status: string; reasons?: string[] }> {
  if (allowance() - (await callsToday(db, PURPOSES)) < MAX_CALLS_PER_LESSON) return { section: null, status: "night allowance used" };
  if (!llmConfigured() || (await flag("ai_saver", db)).on) return { section: null, status: "AI off or saver on" };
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
    const b = await buildLesson(job.input, { writer: budgetedLLM("lesson", db, getLLM()), checker: fastLLM("lesson-check") });
    await save({ status: b.approve ? "approved" : "draft", auto_approved: b.approve, content: b.content ?? {}, sources: b.sources, checks: b.checks, model: b.model });
    return { section: next.sectionId, status: b.approve ? "approved" : "draft", reasons: b.approve ? undefined : b.checks.reasons.slice(0, 5) };
  } catch (e) {
    // busy or out of quota: nothing saved, the section is tried again on a later run
    return { section: next.sectionId, status: `stopped: ${(e as Error).message.slice(0, 120)}` };
  }
}
