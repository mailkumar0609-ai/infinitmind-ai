import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { getSupabaseAdminServer } from "@/lib/supabaseServer";
import { getLLM, llmConfigured } from "@/lib/llm";
import { BudgetExceeded, budgetedLLM, monthlyBudget, nightCallsLeft, usageThisMonth } from "@/lib/llmBudget";
import { calculationBody, isCalculation, lowYield, partitionFailures, solveCalculation, TRANSIENT, type PastQuestion } from "@/lib/agents/solutions";
import { explainQuestion } from "@/lib/agents/explainer";
import { fastLLM, solutionSources } from "@/lib/rag/server";
import { chapterWeight } from "@/lib/course/server";

/**
 * Worked solutions written ahead of time (src/lib/agents/solutions.ts), every 10 minutes (Supabase pg_cron →
 * /api/agent/solutions) until every live Physics and Chemistry question has one. Most-asked chapters first. Uses at most
 * BUDGET_SHARE of the month's AI budget, so students' own AI help always has room. A question that fails its checks is
 * not retried for RETRY_AFTER_DAYS. Saved in question_explanations (English), the same table the "Explain" button uses.
 */
const SUBJECTS = ["physics", "chemistry"];
const BUDGET_SHARE = 0.5;
const RETRY_AFTER_DAYS = 30;
const DEADLINE_MS = 240_000;
const MAX_PER_RUN = 40;
/**
 * Version of the checks. A failure recorded under an older version is tried once more under the new one:
 * v2 (7 Nov 2026) gives concept questions wider evidence (more NCERT passages, a search on the options too, and
 * credited OpenStax passages) and calculation retries the stronger model (LLM_STRONG_MODEL) when one is set.
 * "code got (X), official key is (Y)" is never retried: the key is never changed (rule 5).
 */
const CHECKS_VERSION = 3;
// v3 (9 Nov 2026): 509 of 636 failures were concept questions on the small model (writer refusals and a checker that
// disagreed with itself; only 11 ever passed). Concept questions now use the main model for writer and checker, and the
// writer may explain from any passage that states the fact. Calculation stays on the small model: code proves it.


export async function runSolutions(db: SupabaseClient = getSupabaseAdminServer(), started = Date.now()) {
  const out = { solved: 0, calculation: 0, concept: 0, failed: 0, remaining: 0, stopped: "" };
  if (!llmConfigured()) return { ...out, stopped: "no AI model configured" };
  const used = await usageThisMonth(db);
  if (used.inputTokens + used.outputTokens > monthlyBudget() * BUDGET_SHARE) return { ...out, stopped: "half of this month's AI budget is used; students come first" };

  // every live P/C question with an official key, minus those already explained or failed recently
  const all: { id: string; stem_en: string; chapter_id: string | null; paper_id: string | null; answer: string }[] = [];
  for (let from = 0; ; from += 1000) {
    const { data } = await db
      .from("questions")
      .select("id, stem_en, chapter_id, paper_id, answer").eq("exam", "neet")
      .eq("status", "approved")
      .in("subject_id", SUBJECTS)
      .in("answer", ["A", "B", "C", "D"])
      .neq("key_status", "disputed")
      .order("id")
      .range(from, from + 999);
    all.push(...((data ?? []) as typeof all));
    if (!data || data.length < 1000) break;
  }
  const done = new Set<string>();
  for (let from = 0; ; from += 1000) {
    const { data } = await db.from("question_explanations").select("question_id").eq("lang", "en").order("question_id").range(from, from + 999);
    for (const r of data ?? []) done.add(r.question_id as string);
    if (!data || data.length < 1000) break;
  }
  const { data: failedRows } = await db
    .from("agent_events")
    .select("detail")
    .eq("agent", "solutions")
    .eq("action", "failed")
    .gte("created_at", new Date(Date.now() - RETRY_AFTER_DAYS * 86_400_000).toISOString())
    .limit(10000);
  const { blocked: failed, retry } = partitionFailures((failedRows ?? []).map((r) => r.detail as { q?: string; why?: string; v?: number }), CHECKS_VERSION);
  const todo = all
    .filter((q) => !done.has(q.id) && !failed.has(q.id))
    .sort((a, b) => chapterWeight(b.chapter_id ?? "") - chapterWeight(a.chapter_id ?? "") || (b.paper_id ?? "").localeCompare(a.paper_id ?? "") || a.id.localeCompare(b.id));
  out.remaining = todo.length;

  const llm = fastLLM("solutions");
  const conceptWriter = budgetedLLM("solutions", db, getLLM());
  const conceptChecker = budgetedLLM("solutions-check", db, getLLM());
  let conceptTried = 0;
  for (const q of todo.slice(0, MAX_PER_RUN)) {
    if (Date.now() - started > DEADLINE_MS) break;
    if (!(await nightCallsLeft(db))) {
      out.stopped = "tonight's AI allowance is used (the rest of the day's quota is kept for students); continues tomorrow night";
      break;
    }
    const { data: opts } = await db.from("question_options").select("label, text_en").eq("question_id", q.id).order("label");
    const options = ((opts ?? []) as { label: string; text_en: string }[]).map((o) => ({ label: o.label, text: o.text_en }));
    const pq: PastQuestion = { stem: q.stem_en, options, key: q.answer };
    try {
      if (options.length !== 4) throw new Error("not 4 options");
      let body: string;
      let checkedBy: string;
      let sources: unknown[] = [];
      if (isCalculation(pq)) {
        const r = await solveCalculation(pq, llm, retry.has(q.id) ? process.env.LLM_STRONG_MODEL || undefined : undefined);
        if (!r.ok) throw new Error(r.why);
        body = calculationBody(pq, r.steps);
        checkedBy = "code: every step calculated, numbers from the question, result = official key";
        out.calculation++;
      } else {
        if (lowYield(conceptTried, out.concept)) {
          out.stopped = `concept solutions pass too rarely (${out.concept} of ${conceptTried}); stopped to protect the budget`;
          break;
        }
        conceptTried++;
        const src = await solutionSources(q.id, q.stem_en, options.map((o) => o.text).join(" "), q.chapter_id);
        if (!src.length) throw new Error("no NCERT passage found");
        const r = await explainQuestion({ stem: q.stem_en, options: Object.fromEntries(options.map((o) => [o.label, o.text])), answer: q.answer }, src, "en", { llm: conceptWriter, checker: conceptChecker });
        if (r.outcome.kind !== "answer" || !r.checked) throw new Error(r.outcome.kind !== "answer" ? "NCERT passages do not support the key" : "second check did not agree");
        const cited = new Set(r.outcome.cited);
        body = r.outcome.text;
        sources = src.filter((s) => cited.has(s.n)).map((s) => ({ n: s.n, chunkId: s.chunkId, chapterId: s.chapterId, heading: s.heading, ...(s.credit ? { credit: s.credit, url: s.url } : {}) }));
        checkedBy = src.some((s) => s.credit && cited.has(s.n)) ? "second model check against the cited NCERT and OpenStax passages" : "second model check against the cited NCERT passages";
        out.concept++;
      }
      await db.from("question_explanations").upsert(
        { question_id: q.id, lang: "en", answer: q.answer, body, sources, model: process.env.LLM_MODEL ?? null, checked_by: checkedBy, reports: 0, withdrawn_at: null },
        { onConflict: "question_id,lang" },
      );
      out.solved++;
      out.remaining--;
    } catch (e) {
      if (e instanceof BudgetExceeded) {
        out.stopped = "monthly AI budget reached";
        break;
      }
      // a busy or rate-limited AI service is not the question's fault: stop this run, try again in 10 minutes
      if (TRANSIENT.test((e as Error).message)) {
        out.stopped = "AI service busy (rate limit); continues next run";
        break;
      }
      out.failed++;
      out.remaining--;
      await db.from("agent_events").insert({ student_id: null, agent: "solutions", action: "failed", detail: { q: q.id, why: (e as Error).message.slice(0, 200), v: CHECKS_VERSION } });
    }
  }
  return out;
}
