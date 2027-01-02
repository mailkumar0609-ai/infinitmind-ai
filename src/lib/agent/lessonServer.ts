import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { getSupabaseAdminServer } from "@/lib/supabaseServer";
import { GEMINI_FREE_LIGHT, GEMINI_FREE_LIGHT2, GEMMA_FREE, freePictureLLM, withinRun, freeTestModel, geminiKeyIsFree, getLLM, llmConfigured, type LLMProvider } from "@/lib/llm";
import { budgetedLLM, callsToday } from "@/lib/llmBudget";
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
/** On the free models (NCERT and OpenStax text only, never a student's): Gemini writes, Gemma checks; every lesson gate stays the same. */
const FREE_LESSON_CALLS = 700;
const lessonLLM = (role: "writer" | "checker"): LLMProvider => (!freeTestModel() ? getLLM() : withinRun(freePictureLLM(role === "writer" ? [GEMINI_FREE_LIGHT2, GEMINI_FREE_LIGHT] : [...GEMMA_FREE, GEMINI_FREE_LIGHT]), 150_000, 45_000));
const MAX_CALLS_PER_LESSON = 12;
/** Lessons rejected before this time (the first prompt) are written once more with the improved prompt. */
const RETRY_REJECTED_BEFORE = "2026-11-08T13:20:00Z";
/** On free models the lessons rejected in 2026 cost nothing to try once more, so they are. */
const FREE_RETRY_REJECTED_BEFORE = "2027-01-02T13:00:00Z";

/** The next `n` sections to write: highest-weight chapters first, inside a chapter the most-asked sections first. */
async function nextSections(db: SupabaseClient, n: number): Promise<{ chapterId: string; sectionId: string }[]> {
  const { data: chapters } = await db.from("chapters").select("id").eq("in_current_syllabus", true);
  // done: approved, written after the prompt fix (RETRY_REJECTED_BEFORE), or skipped for having no text. Lessons rejected
  // before the fix are written again with the better prompt.
  const rows = await pageAll<{ section_id: string; status: string; created_at: string; idea: unknown }>((f, t) =>
    db.from("lessons").select("section_id, status, created_at, idea:content->idea").eq("lang", "en").eq("prompt_version", LESSON_PROMPT_VERSION).order("section_id").range(f, t),
  );
  const tried = new Set(rows.filter((r) => r.status === "approved" || r.created_at >= (freeTestModel() ? FREE_RETRY_REJECTED_BEFORE : RETRY_REJECTED_BEFORE) || !r.idea).map((r) => r.section_id));
  const out: { chapterId: string; sectionId: string }[] = [];
  // LESSON_FOCUS_CHAPTERS (comma-separated chapter ids, in order): a small budget finishes these whole chapters first
  // and writes nothing else; empty = every chapter, highest forecast weight first
  // (the focus list only saves paid credit, so free models ignore it)
  const focus = (freeTestModel() ? "" : (process.env.LESSON_FOCUS_CHAPTERS ?? "")).split(",").map((x) => x.trim()).filter(Boolean);
  const all = (chapters ?? []).map((c) => c.id as string);
  const order = focus.length ? focus.filter((c) => all.includes(c)) : all.sort((a, b) => chapterWeight(b) - chapterWeight(a));
  for (const ch of order) {
    if (out.length >= n) break;
    const { data: secs } = await db.from("ncert_sections").select("id, in_current_syllabus").eq("chapter_id", ch);
    const open = (secs ?? []).filter((s) => s.in_current_syllabus !== false && !tried.has(s.id as string)).map((s) => s.id as string);
    if (!open.length) continue;
    const lines = await pageAll<{ section_id: string; asked: number }>((f, t) => db.from("ncert_lines").select("section_id, asked").eq("chapter_id", ch).order("id").range(f, t));
    const asked = new Map<string, number>();
    for (const l of lines) asked.set(l.section_id, (asked.get(l.section_id) ?? 0) + Number(l.asked));
    for (const id of open.sort((a, b) => (asked.get(b) ?? 0) - (asked.get(a) ?? 0) || a.localeCompare(b)).slice(0, n - out.length)) out.push({ chapterId: ch, sectionId: id });
  }
  return out;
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

type OneResult = { section: string | null; status: string; reasons?: string[] };

/** Lessons written at the same time in one run (each is about 6–12 AI calls). LESSON_PARALLEL overrides. */
const parallel = () => {
  const n = Number(process.env.LESSON_PARALLEL);
  return Number.isFinite(n) && n >= 1 ? Math.min(Math.floor(n), 12) : 6;
};

async function writeOne(db: SupabaseClient, next: { chapterId: string; sectionId: string }): Promise<OneResult> {
  const job = (await loadJobs(db, next.chapterId, next.sectionId))[0];
  const save = (row: Record<string, unknown>) =>
    db.from("lessons").upsert({ section_id: next.sectionId, chapter_id: next.chapterId, lang: "en", prompt_version: LESSON_PROMPT_VERSION, created_at: new Date().toISOString(), ...row }, { onConflict: "section_id,lang,prompt_version" });
  if (!job) {
    // no NCERT text for this section: remember it so the next run moves on
    await save({ status: "draft", auto_approved: false, content: {}, checks: { reasons: ["no NCERT passage or examples"] } });
    return { section: next.sectionId, status: "skipped" };
  }
  try {
    const b = await buildLesson(job.input, { writer: oneAtATime(budgetedLLM("lesson", db, lessonLLM("writer")), "writer"), checker: oneAtATime(budgetedLLM("lesson-check", db, lessonLLM("checker")), "checker") });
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

export async function runLessonsAtNight(db: SupabaseClient = getSupabaseAdminServer()): Promise<OneResult & { results?: OneResult[] }> {
  const free = !!freeTestModel();
  // founder decision 2026-11-09: paid credit is not for this job. It runs on free models, or when PAID_NIGHT_JOBS=on.
  if (!free && process.env.PAID_NIGHT_JOBS !== "on") return { section: null, status: "paused: free models are off" };
  if (free && (process.env.GEMINI_FREE_SOLVER !== "on" || !(await geminiKeyIsFree()).free)) return { section: null, status: "free Gemini not available" };
  const left = (free ? FREE_LESSON_CALLS : allowance()) - (await callsToday(db, PURPOSES));
  const slots = Math.min(free ? 2 : parallel(), Math.floor(left / MAX_CALLS_PER_LESSON));
  if (slots < 1) return { section: null, status: "night allowance used" };
  if (!llmConfigured() || (await flag("ai_saver", db)).on) return { section: null, status: "AI off or saver on" };
  // yield guard: if the last 12 lessons mostly failed the checks (a bad prompt or a model change), stop spending for an
  // hour instead of burning money on rejects; one run then tries again
  const { data: recent } = await db.from("lessons").select("status,created_at").gte("created_at", RETRY_REJECTED_BEFORE).order("created_at", { ascending: false }).limit(12);
  if (recent && recent.length >= 12 && recent.filter((r) => r.status === "approved").length < 3 && Date.now() - new Date(recent[0].created_at).getTime() < 60 * 60_000) {
    return { section: null, status: "paused an hour: fewer than 3 of the last 12 lessons passed" };
  }
  // teaching layers for approved lessons (2 calls each, they make a lesson ready for class) and new lessons run side by side
  const layersP = buildNextTeachingLayers(db, slots).catch((e) => [{ section: null, status: `layer stopped: ${(e as Error).message.slice(0, 400)}` }] as OneResult[]);
  const nexts = await nextSections(db, slots);
  const results = await Promise.all(nexts.map((n) => writeOne(db, n)));
  const layers = (await layersP).filter((r) => r.section);
  const all = [...layers, ...results];
  if (!all.length) return { section: null, status: "all sections written" };
  const count = (pred: (r: OneResult) => boolean) => all.filter(pred).length;
  const status = `${count((r) => r.status === "approved")} lessons approved, ${count((r) => r.status === "draft")} rejected, ${count((r) => r.status.startsWith("teaching layer approved"))} layers, ${count((r) => r.status.startsWith("stopped") || r.status.includes("retry") || r.status.includes("failed"))} stopped`;
  return { section: all[0].section, status, results: all.map((r) => ({ section: r.section, status: r.status.slice(0, 400) })) };
}

/** Teaching layers (teachingLayer.ts) for up to `n` approved lessons that have none: 1 writer call + 1 fact check each. */
export async function buildNextTeachingLayers(db: SupabaseClient, n: number): Promise<OneResult[]> {
  const { data: lessons } = await db.from("lessons").select("id, section_id, content, sources").eq("status", "approved").eq("lang", "en").is("withdrawn_at", null).limit(500);
  const { data: done } = await db.from("lesson_teaching").select("lesson_id").eq("version", TEACHING_VERSION);
  const have = new Set((done ?? []).map((d) => d.lesson_id as string));
  const todo = (lessons ?? []).filter((x) => !have.has(x.id as string)).slice(0, n);
  return Promise.all(todo.map((l) => layerFor(db, l as { id: string; section_id: string; content: unknown; sources: unknown }).catch((e) => ({ section: l.section_id as string, status: `layer stopped: ${(e as Error).message.slice(0, 400)}` }))));
}

async function layerFor(db: SupabaseClient, l: { id: string; section_id: string; content: unknown; sources: unknown }): Promise<OneResult> {
  const content = l.content as LessonContent;
  const sources = l.sources as LessonSource[];
  const { data: sec } = await db.from("ncert_sections").select("section_no, title_en").eq("id", l.section_id).maybeSingle();
  const writer = budgetedLLM("lesson", db, lessonLLM("writer"));
  const checker = budgetedLLM("lesson-check", db, lessonLLM("checker"));
  const reply = await writer.complete(variantsRequest(`${sec?.section_no ?? ""} ${sec?.title_en ?? ""}`.trim(), content.idea, sources));
  const drafts = parseVariants(reply.text, content.idea.length, sources);
  const verdicts = drafts.length ? parseFacts((await checker.complete(factCheckRequest(sources, drafts))).text, drafts.length) : [];
  const kept = drafts.filter((_, i) => verdicts[i]?.ok === true);
  const ok = layerReady(kept, content.idea.length);
  // never replace a layer that already works with a failed attempt
  if (!ok) {
    const { data: had } = await db.from("lesson_teaching").select("status").eq("lesson_id", l.id).maybeSingle();
    if (had?.status === "approved") return { section: l.section_id, status: "teaching layer kept (new version failed)" };
  }
  await db.from("lesson_teaching").upsert(
    { lesson_id: l.id, version: TEACHING_VERSION, status: ok ? "approved" : "failed", variants: ok ? kept : null, why: ok ? null : `${kept.length} of ${drafts.length} variants passed`, model: reply.model ?? null },
    { onConflict: "lesson_id" },
  );
  return { section: l.section_id, status: ok ? `teaching layer approved (${kept.length} variants)` : "teaching layer failed" };
}
