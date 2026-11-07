import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { getSupabaseAdminServer } from "@/lib/supabaseServer";
import { getLLM, llmConfigured } from "@/lib/llm";
import { budgetedLLM, nightCallsLeft } from "@/lib/llmBudget";
import { fastLLM } from "@/lib/rag/server";
import { flag } from "@/lib/ops";
import { cleanLine, usableLine } from "@/lib/ncertLineQuality";
import { chapterWeight } from "@/lib/course/server";
import { SHEET_MAX_LINES, SHEET_PROMPT_VERSION, writeSheet, type SheetContent, type SheetSourceLine } from "@/lib/agents/sheetWriter";

/**
 * Writes the AI part of a chapter's revision sheet: the first time any student opens the sheet (after the page is
 * sent, so they never wait) and at night for the most-weighted chapters. One writer per chapter at a time (a
 * "pending" row is claimed first); a failed chapter is tried again after RETRY_DAYS. Background AI: paused by the AI
 * saver and counted in the night allowance.
 */
const RETRY_DAYS = 7;
const STALE_PENDING_MIN = 15;
const TIER_RANK: Record<string, number> = { gold: 0, high: 1, core: 2, rest: 3 };

async function sourceLines(db: SupabaseClient, chapterId: string): Promise<SheetSourceLine[]> {
  const { data } = await db.from("ncert_lines").select("id, text, tier, asked, chunk_id, seq").eq("chapter_id", chapterId).limit(3000);
  const rows = (data ?? []) as { id: string; text: string; tier: string; asked: number; chunk_id: string; seq: number }[];
  const picked = rows
    .filter((r) => usableLine(r.text))
    .map((r) => ({ ...r, text: cleanLine(r.text, r.id) }))
    .sort((a, b) => TIER_RANK[a.tier] - TIER_RANK[b.tier] || b.asked - a.asked || a.chunk_id.localeCompare(b.chunk_id) || a.seq - b.seq)
    .slice(0, SHEET_MAX_LINES)
    // back into book order, so the summary can follow the chapter
    .sort((a, b) => a.chunk_id.localeCompare(b.chunk_id) || a.seq - b.seq);
  return picked.map((r, i) => ({ n: i + 1, id: r.id, text: r.text, asked: r.asked }));
}

/** Claims the chapter (so two requests never write it twice); true when this caller should write it. */
async function claim(db: SupabaseClient, chapterId: string): Promise<boolean> {
  const { data: row } = await db.from("chapter_sheets").select("status, version, requested_at, generated_at").eq("chapter_id", chapterId).maybeSingle();
  const now = Date.now();
  if (row) {
    if (row.status === "approved" && row.version === SHEET_PROMPT_VERSION) return false;
    if (row.status === "pending" && now - Date.parse(row.requested_at as string) < STALE_PENDING_MIN * 60_000) return false;
    if (row.status === "failed" && row.version === SHEET_PROMPT_VERSION && now - Date.parse((row.generated_at as string) ?? (row.requested_at as string)) < RETRY_DAYS * 86_400_000) return false;
    const { data } = await db.from("chapter_sheets").update({ status: "pending", requested_at: new Date().toISOString(), version: SHEET_PROMPT_VERSION }).eq("chapter_id", chapterId).eq("requested_at", row.requested_at).select("chapter_id");
    return !!data?.length;
  }
  const { error } = await db.from("chapter_sheets").insert({ chapter_id: chapterId, status: "pending", version: SHEET_PROMPT_VERSION });
  return !error;
}

export async function generateSheet(chapterId: string, db: SupabaseClient = getSupabaseAdminServer()): Promise<"approved" | "failed" | "skipped"> {
  if (!llmConfigured() || (await flag("ai_saver", db)).on) return "skipped";
  if (!(await claim(db, chapterId))) return "skipped";
  try {
    const { data: ch } = await db.from("chapters").select("name_en").eq("id", chapterId).maybeSingle();
    const lines = await sourceLines(db, chapterId);
    const r = await writeSheet((ch?.name_en as string) ?? chapterId, lines, budgetedLLM("sheet", db, getLLM()), fastLLM("sheet-check"));
    await db
      .from("chapter_sheets")
      .update(r.ok ? { status: "approved", content: r.content, dropped: r.dropped, why: null, model: process.env.LLM_MODEL ?? null, generated_at: new Date().toISOString() } : { status: "failed", why: r.why, generated_at: new Date().toISOString() })
      .eq("chapter_id", chapterId);
    return r.ok ? "approved" : "failed";
  } catch (e) {
    // a busy AI service is not the chapter's fault: free it for the next try
    await db.from("chapter_sheets").delete().eq("chapter_id", chapterId).eq("status", "pending");
    console.error(`[sheet] ${chapterId}:`, (e as Error).message);
    return "skipped";
  }
}

export async function approvedSheet(chapterId: string, db: SupabaseClient = getSupabaseAdminServer()): Promise<SheetContent | null> {
  // only a sheet written under the current version (older ones were written from uncleaned lines)
  const { data } = await db.from("chapter_sheets").select("content").eq("chapter_id", chapterId).eq("status", "approved").eq("version", SHEET_PROMPT_VERSION).maybeSingle();
  return (data?.content as SheetContent | undefined) ?? null;
}

/** Night: the most-weighted chapters without a sheet, a few per run, inside the night AI allowance. */
export async function runSheetsAtNight(db: SupabaseClient = getSupabaseAdminServer(), max = 3) {
  const out = { written: 0, failed: 0, stopped: "" };
  const { data: chapters } = await db.from("chapters").select("id").eq("in_current_syllabus", true);
  const { data: done } = await db.from("chapter_sheets").select("chapter_id, status, version");
  const have = new Set((done ?? []).filter((d) => d.status !== "failed" && d.version === SHEET_PROMPT_VERSION).map((d) => d.chapter_id as string));
  const todo = (chapters ?? []).map((c) => c.id as string).filter((id) => !have.has(id)).sort((a, b) => chapterWeight(b) - chapterWeight(a));
  for (const id of todo.slice(0, max)) {
    if (!(await nightCallsLeft(db))) {
      out.stopped = "night AI allowance used";
      break;
    }
    const r = await generateSheet(id, db);
    if (r === "approved") out.written++;
    else if (r === "failed") out.failed++;
    else {
      out.stopped = "AI busy or saver on";
      break;
    }
  }
  return out;
}

/** "Test yourself": 5 approved questions on the chapter's most-asked NCERT lines, unseen first. */
export async function sheetTestIds(chapterId: string, studentId: string, db: SupabaseClient = getSupabaseAdminServer(), n = 5): Promise<string[]> {
  const lines = await sourceLines(db, chapterId);
  if (!lines.length) return [];
  const { data: links } = await db.from("question_lines").select("question_id, line_id, score, questions!inner(status)").in("line_id", lines.map((l) => l.id)).eq("questions.status", "approved").order("score", { ascending: false }).limit(400);
  const asked = new Map(lines.map((l) => [l.id, l.asked]));
  const ranked = [...new Map((links ?? []).map((l) => [l.question_id as string, asked.get(l.line_id as string) ?? 0])).entries()].sort((a, b) => b[1] - a[1]).map(([q]) => q);
  const { data: seenRows } = await db.from("attempts").select("result").eq("student_id", studentId).not("result", "is", null).order("submitted_at", { ascending: false }).limit(60);
  const seen = new Set((seenRows ?? []).flatMap((a) => ((a.result as { questions?: { questionId: string }[] } | null)?.questions ?? []).map((q) => q.questionId)));
  return [...ranked.filter((q) => !seen.has(q)), ...ranked.filter((q) => seen.has(q))].slice(0, n);
}

/** NEET weight of a chapter: past-paper questions per year since 2016 (approved, any status of the key). */
export async function chapterYearly(chapterId: string, db: SupabaseClient = getSupabaseAdminServer()): Promise<number | null> {
  const { data } = await db.from("questions").select("id, papers!inner(year)").eq("chapter_id", chapterId).eq("source", "pyq").gte("papers.year", 2016);
  const years = new Set((data ?? []).map((q) => (q.papers as unknown as { year: number }).year));
  return data?.length ? Math.round((data.length / Math.max(1, new Date().getFullYear() - 2016)) * 10) / 10 : years.size ? 0 : null;
}
