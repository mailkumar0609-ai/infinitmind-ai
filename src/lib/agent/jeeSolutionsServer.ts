import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { lowYield, TRANSIENT } from "@/lib/agents/solutions";
import { keyText, solveJee, type OfficialKey } from "@/lib/agents/jeeSolver";
import { jeeSolution } from "@/lib/jee/solutions";
import { getLLM, llmConfigured } from "@/lib/llm";
import { BudgetExceeded, budgetedLLM, monthlyBudget, nightCallsLeft, usageThisMonth } from "@/lib/llmBudget";
import { pageAll } from "@/lib/db/pageAll";
import { siteUrl } from "@/lib/publicTopics";
import { getSupabaseAdminServer } from "@/lib/supabaseServer";

/**
 * Worked solutions for official JEE questions, ahead of time (agents/jeeSolver.ts has the checks). Called by the same job
 * as the NEET solutions (/api/agent/solutions). Newest papers first. At most half of the month's AI budget; a question
 * that fails its checks is not tried again for 60 days. On the free models freeSolutionsServer.ts does this work instead. Also files a question without a chapter when solver and checker agree.
 */
const DEADLINE_MS = 170_000; // a question can take 200 s in the worst case of two calls; the job has 300 s
const RETRY_AFTER_DAYS = 60;

interface Row extends OfficialKey {
  id: string;
  subject: string;
  chapter: string | null;
  path: string;
}

export async function runJeeSolutions(db: SupabaseClient = getSupabaseAdminServer(), started = Date.now()) {
  const out = { solved: 0, failed: 0, filed: 0, remaining: 0, stopped: "" };
  if (!llmConfigured()) return { ...out, stopped: "no AI model configured" };
  const used = await usageThisMonth(db);
  if (used.inputTokens + used.outputTokens > monthlyBudget() * 0.5) return { ...out, stopped: "half of this month's AI budget is used; students come first" };

  const [questions, explained, failed, { data: ch }] = await Promise.all([
    pageAll<{ id: string; subject_id: string; chapter_id: string | null; diagram_path: string; answer: string | null; answer_numeric: string | null; answer_multi: string | null }>((a, b) =>
      db.from("questions").select("id, subject_id, chapter_id, diagram_path, answer, answer_numeric, answer_multi").in("exam", ["jee-main", "jee-advanced"]).eq("status", "approved").eq("picture_only", true).neq("key_status", "disputed").neq("answer", "BONUS").order("id").range(a, b),
    ).then(async (x) => [
      ...x,
      // neq leaves out rows without an option letter (numerical and multiple-correct questions)
      ...(await pageAll<(typeof x)[number]>((a, b) => db.from("questions").select("id, subject_id, chapter_id, diagram_path, answer, answer_numeric, answer_multi").in("exam", ["jee-main", "jee-advanced"]).eq("status", "approved").eq("picture_only", true).neq("key_status", "disputed").is("answer", null).order("id").range(a, b))),
    ]),
    pageAll<{ question_id: string }>((a, b) => db.from("question_explanations").select("question_id").eq("lang", "en").order("question_id").range(a, b)),
    pageAll<{ detail: { q?: string; free?: boolean } | null }>((a, b) =>
      db.from("agent_events").select("id, detail").eq("agent", "jee-solutions").eq("action", "failed").gte("created_at", new Date(Date.now() - RETRY_AFTER_DAYS * 86_400_000).toISOString()).order("id").range(a, b),
    ),
    db.from("chapters").select("id, name_en, subject_id").in("subject_id", ["mathematics", "physics", "chemistry"]),
  ]);
  const skip = new Set([...explained.map((e) => e.question_id), // a question that only a free model failed gets another chance from a paid one
    ...failed.flatMap((f) => (f.detail?.q && !f.detail.free ? [f.detail.q] : []))]);
  const todo: Row[] = questions
    .filter((q) => !skip.has(q.id) && !jeeSolution(q.id) && q.diagram_path)
    .map((q) => ({ id: q.id, subject: q.subject_id, chapter: q.chapter_id, path: q.diagram_path, answer: q.answer, numeric: q.answer_numeric, multi: q.answer_multi }))
    .filter((q) => keyText(q))
    .sort((a, b) => b.id.localeCompare(a.id));
  out.remaining = todo.length;
  const model = process.env.LLM_MODEL ?? null;
  const solver = budgetedLLM("jee-solutions", db, getLLM());
  const checker = budgetedLLM("jee-solutions-check", db, getLLM());

  for (const q of todo) {
    if (Date.now() - started > DEADLINE_MS) break;
    if (lowYield(out.solved + out.failed, out.solved)) {
      out.stopped = `solutions pass too rarely (${out.solved} of ${out.solved + out.failed}); stopped to protect the budget`;
      break;
    }
    if (!(await nightCallsLeft(db))) {
      out.stopped = "tonight's AI allowance is used; continues tomorrow night";
      break;
    }
    try {
      const res = await fetch(`${siteUrl()}/${q.path.replace(/^\/+/, "")}`);
      if (!res.ok) throw new Error(`503 picture not reachable (${res.status})`);
      const image = { mediaType: "image/webp" as const, data: Buffer.from(await res.arrayBuffer()).toString("base64") };
      const chapters = (ch ?? []).filter((c) => c.subject_id === q.subject).map((c) => ({ id: c.id as string, name: c.name_en as string }));
      const r = await solveJee({ image, key: q, chapters }, { solver, checker });
      if (!r.ok) throw new Error(r.why);
      const { error } = await db
        .from("question_explanations")
        .upsert({ question_id: q.id, lang: "en", answer: keyText(q), body: r.body, sources: [], model, checked_by: "official-key", reports: 0, withdrawn_at: null }, { onConflict: "question_id,lang" });
      if (error) throw new Error(`503 not saved: ${error.message}`);
      out.solved++;
      if (!q.chapter && r.chapterId) {
        await db.from("questions").update({ chapter_id: r.chapterId }).eq("id", q.id).is("chapter_id", null);
        out.filed++;
      }
    } catch (e) {
      const why = (e as Error).message;
      if (e instanceof BudgetExceeded) {
        out.stopped = "monthly AI budget reached";
        break;
      }
      // a refusal by the service (any code) says nothing about the question
      if ((TRANSIENT.test(why) || why.startsWith("LLM request failed")) && !why.startsWith("checker") && !why.startsWith("answer")) {
        out.stopped = `AI service busy; continues next run (${why.slice(0, 120)})`;
        break;
      }
      out.failed++;
      await db.from("agent_events").insert({ student_id: null, agent: "jee-solutions", action: "failed", detail: { q: q.id, why: why.slice(0, 200) } });
    }
    out.remaining--;
  }
  return out;
}
