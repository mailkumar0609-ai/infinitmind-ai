import "server-only";
import { chapterWeight } from "@/lib/course/server";
import { llmConfigured } from "@/lib/llm";
import { getSupabaseAdminServer } from "@/lib/supabaseServer";
import { generateDrafts, listSections } from "@/lib/admin/generation";
import { GENERATOR_STYLES } from "@/lib/agents/generator";
import { budgetedLLM } from "@/lib/llmBudget";
import { GATE_VERSION, REPORTS_TO_WITHDRAW, cardRuleProblem, checkCards, healthProblem } from "@/lib/agents/qualityGate";

/**
 * Content Agent — keeps the question bank and line cards growing and clean with no human reviewer
 * (CLAUDE.md rule 4, founder decision 2026-10-22). Run by the daily cron; every step is capped and logged in the
 * response. Service role only.
 *  1. Health sweep: withdraw live generated questions whose answer statistics look wrong.
 *  2. Card check: draft cards nobody checked yet → structural rules + checker → approve or flag.
 *  3. Generation: new questions for the highest-probability sections that have few generated questions so far;
 *     each one goes live only if the quality gate passes (src/lib/agents/qualityGate.ts).
 * Student reports (reportProblem) withdraw an item as soon as REPORTS_TO_WITHDRAW different students report it.
 */

/** Model calls per run at most (each call writes a few questions and runs their checks). */
const MAX_CALLS = 8;
const QUESTIONS_PER_RUN = () => Math.max(0, Math.min(15, Number(process.env.CONTENT_QUESTIONS_PER_RUN ?? 6)));
const CARDS_PER_RUN = 100;
const CARD_BATCH = 20;
const TARGET_PER_SECTION = 6;
const QUESTIONS_PER_CALL = 3;
const SECTION_FORECAST_MIN = 0.3;

export type ItemKind = "question" | "card";
export type ReportReason = "wrong_answer" | "unclear" | "typo" | "other";
export const REPORT_REASONS: ReportReason[] = ["wrong_answer", "unclear", "typo", "other"];

/** Take an item away from students (back to draft) and record why. Official past-paper questions are not touched. */
export async function withdraw(kind: ItemKind, id: string, reason: string): Promise<boolean> {
  const db = getSupabaseAdminServer();
  const now = new Date().toISOString();
  if (kind === "card") {
    const { count } = await db
      .from("line_cards")
      .update({ status: "draft", withdrawn_reason: reason.slice(0, 300), withdrawn_at: now }, { count: "exact" })
      .eq("id", id)
      .eq("status", "approved");
    return (count ?? 0) > 0;
  }
  const { count } = await db
    .from("questions")
    .update({ status: "draft", needs_review: true, review_reason: reason.slice(0, 300), withdrawn_reason: reason.slice(0, 300), withdrawn_at: now }, { count: "exact" })
    .eq("id", id)
    .in("source", ["generated", "exemplar"]) // past-paper questions are never withdrawn automatically
    .eq("status", "approved");
  return (count ?? 0) > 0;
}

/**
 * A student reports a problem. One report per student and item. The item is withdrawn once enough different
 * students report it (generated and Exemplar questions and cards only — an Exemplar question's text was read from a PDF, so a
 * reading mistake is possible; reports on past-paper questions are kept for the admin).
 */
export async function reportProblem(studentId: string, kind: ItemKind, itemId: string, reason: ReportReason, note: string) {
  const db = getSupabaseAdminServer();
  const { error } = await db
    .from("content_reports")
    .upsert({ student_id: studentId, item_kind: kind, item_id: itemId, reason, note: note.slice(0, 300) || null }, { onConflict: "student_id,item_kind,item_id" });
  if (error) throw new Error("report failed");
  const { count } = await db
    .from("content_reports")
    .select("id", { count: "exact", head: true })
    .eq("item_kind", kind)
    .eq("item_id", itemId)
    .is("resolved_at", null);
  let withdrawn = false;
  if ((count ?? 0) >= REPORTS_TO_WITHDRAW) {
    withdrawn = await withdraw(kind, itemId, `reported by ${count} students`);
  }
  return { reports: count ?? 0, withdrawn };
}

async function healthSweep() {
  const db = getSupabaseAdminServer();
  const { data, error } = await db.rpc("question_item_stats", { p_min: 30 });
  if (error) return { checked: 0, withdrawn: 0, error: "stats unavailable" };
  let withdrawn = 0;
  for (const r of (data ?? []) as { question_id: string; n: number; p_correct: number; top_wrong_share: number; discrimination: number | null }[]) {
    const problem = healthProblem({ n: r.n, pCorrect: r.p_correct, topWrongShare: r.top_wrong_share, discrimination: r.discrimination });
    if (problem && (await withdraw("question", r.question_id, `answer statistics: ${problem}`))) withdrawn++;
  }
  return { checked: (data ?? []).length, withdrawn };
}

async function checkNewCards() {
  const db = getSupabaseAdminServer();
  const { data } = await db
    .from("line_cards")
    .select("id, prompt, answer")
    .eq("status", "draft")
    .is("check_ok", null)
    .is("withdrawn_at", null)
    .order("created_at")
    .limit(CARDS_PER_RUN);
  const cards = (data ?? []) as { id: string; prompt: string; answer: string }[];
  let approved = 0;
  let flagged = 0;
  const now = new Date().toISOString();
  const set = async (id: string, ok: boolean, note: string | null) => {
    await db
      .from("line_cards")
      .update(
        ok
          ? { check_ok: true, checked_by: GATE_VERSION, check_note: null, status: "approved", auto_approved: true, reviewed_at: now }
          : { check_ok: false, checked_by: GATE_VERSION, check_note: note },
      )
      .eq("id", id)
      .eq("status", "draft");
    if (ok) approved++;
    else flagged++;
  };
  const forLlm: typeof cards = [];
  for (const c of cards) {
    const problem = cardRuleProblem(c.prompt, c.answer);
    if (problem) await set(c.id, false, problem);
    else forLlm.push(c);
  }
  for (let i = 0; i < forLlm.length; i += CARD_BATCH) {
    const batch = forLlm.slice(i, i + CARD_BATCH);
    let verdicts;
    try {
      verdicts = (await checkCards(batch, budgetedLLM("check-card", db))).verdicts;
    } catch {
      break; // no LLM (no API key, no credit, or the monthly budget is used up): the rest wait for the next run
    }
    for (const [j, c] of batch.entries()) {
      const v = verdicts[j];
      if (v) await set(c.id, v.ok, v.ok ? null : v.reason);
    }
  }
  return { checked: approved + flagged, approved, flagged };
}

/** Approved questions per chapter (Physics and Chemistry pages included). */
async function liveQuestionsByChapter(): Promise<Map<string, number>> {
  const db = getSupabaseAdminServer();
  const out = new Map<string, number>();
  for (let from = 0; ; from += 1000) {
    const { data } = await db.from("questions").select("chapter_id").eq("exam", "neet").eq("status", "approved").not("chapter_id", "is", null).order("id").range(from, from + 999);
    for (const r of data ?? []) out.set(r.chapter_id as string, (out.get(r.chapter_id as string) ?? 0) + 1);
    if (!data || data.length < 1000) break;
  }
  return out;
}

/** Questions a chapter should have per point of NEET weight; below it the chapter is thin. */
export const LIVE_PER_WEIGHT = 1.5;
export const THIN_FROM = 1;
/** How thin a chapter is: 0 when it has enough live questions for how often NEET asks it, larger when thinner. */
export function thinness(live: number, weight: number): number {
  const want = weight * LIVE_PER_WEIGHT;
  return want > live ? Math.round(((want - live) / Math.max(1, want)) * 100) / 10 : 0;
}

async function generateNew() {
  const budget = QUESTIONS_PER_RUN();
  if (budget === 0 || !llmConfigured()) return { calls: 0, created: 0, live: 0, skipped: "no budget or no API key" };
  // Thin chapters first: live questions compared with how often NEET asks the chapter (chapterNeed), then the forecast.
  const liveBy = await liveQuestionsByChapter();
  const need = (chapterId: string) => thinness(liveBy.get(chapterId) ?? 0, chapterWeight(chapterId));
  const sections = (await listSections())
    .filter((s) => ((s.forecast ?? 0) >= SECTION_FORECAST_MIN || need(s.chapterId) >= THIN_FROM) && s.generated < TARGET_PER_SECTION)
    .sort((a, b) => need(b.chapterId) - need(a.chapterId) || (b.forecast ?? 0) - (a.forecast ?? 0) || a.generated - b.generated);
  let calls = 0;
  let created = 0;
  let live = 0;
  const why: string[] = [];
  for (const s of sections) {
    if (created >= budget || calls >= MAX_CALLS) break;
    const style = GENERATOR_STYLES[s.generated % GENERATOR_STYLES.length];
    // Physics and Chemistry: hard (NEET numericals); Biology: medium
    const pc = s.chapterId.startsWith("phy") || s.chapterId.startsWith("che");
    const out = await generateDrafts(null, s.id, pc ? "direct" : style, pc ? "hard" : "medium", Math.min(QUESTIONS_PER_CALL, budget - created));
    calls++;
    // why drafts were dropped before the gate (shown in the run summary so a systematic problem is visible)
    for (const r of out.rejected ?? []) if (why.length < 6) why.push(`${s.chapterId}: ${r.reason}`.slice(0, 160));
    if (out.error) {
      why.push(out.error.slice(0, 200));
      break; // a failing model call will fail again this run
    }
    created += out.created;
    live += out.autoApproved;
  }
  return { calls, created, live, why };
}

/** One run of the Content Agent. Each step runs even if an earlier one failed. */
export async function runContentAgent() {
  const step = async <T>(f: () => Promise<T>) => {
    try {
      return await f();
    } catch (e) {
      return { error: (e as Error).message.slice(0, 200) };
    }
  };
  return { health: await step(healthSweep), cards: await step(checkNewCards), generation: await step(generateNew) };
}
