import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { lowYield, TRANSIENT } from "@/lib/agents/solutions";
import { keyText, solveJee, type OfficialKey } from "@/lib/agents/jeeSolver";
import { jeeSolution } from "@/lib/jee/solutions";
import { freeRequestsLeft, freePictureLLM, freePictureOrder, freeTestModel, geminiKeyIsFree, getLLM, llmConfigured, type LLMProvider } from "@/lib/llm";
import { BudgetExceeded, FREE_BACKGROUND, budgetedLLM, callsToday, monthlyBudget, nightCallsLeft, usageThisMonth } from "@/lib/llmBudget";
import { pageAll } from "@/lib/db/pageAll";
import { siteUrl } from "@/lib/publicTopics";
import { getSupabaseAdminServer } from "@/lib/supabaseServer";

/**
 * Worked solutions for official JEE questions, ahead of time (agents/jeeSolver.ts has the checks). Called by the same job
 * as the NEET solutions (/api/agent/solutions). Newest papers first. At most half of the month's AI budget; a question
 * that fails its checks is not tried again for 60 days. Also files a question without a chapter when solver and checker agree.
 */
const DEADLINE_MS = 170_000; // a question can take 200 s in the worst case of two calls; the job has 300 s
const RETRY_AFTER_DAYS = 60;
/**
 * Free models (founder, 2027-01-02): Google's free tier first, then OpenRouter's free models, which allow about 50 requests
 * a day for the whole account, refused ones included; FREE_RESERVE of those are left for the founder's own trials.
 * One question per run, solved and checked by two different models.
 */
const FREE_RESERVE = 15;
const FREE_CALLS_A_DAY = 30; // used only when OpenRouter does not tell what is left
const FREE_SOLVE_MS = 150_000;
const FREE_CHECK_MS = 110_000;

/** A limit on the whole wait, so that a run ends before the platform stops it. */
function timed(llm: LLMProvider, ms: number, answeredBy: (model: string) => void = () => undefined): LLMProvider {
  return {
    complete: (req) => {
      let timer: ReturnType<typeof setTimeout>;
      const limit = new Promise<never>((_, no) => (timer = setTimeout(() => no(new Error(`504 timeout after ${ms} ms`)), ms)));
      return Promise.race([llm.complete(req).then((r) => (answeredBy(r.model), r)), limit]).finally(() => clearTimeout(timer));
    },
  };
}

interface Row extends OfficialKey {
  id: string;
  subject: string;
  chapter: string | null;
  path: string;
}

export async function runJeeSolutions(db: SupabaseClient = getSupabaseAdminServer(), started = Date.now()) {
  const out = { solved: 0, failed: 0, filed: 0, remaining: 0, stopped: "" };
  if (!llmConfigured()) return { ...out, stopped: "no AI model configured" };
  const free = freeTestModel();
  let gemini = false;
  let openRouter = false;
  if (free) {
    const [google, left] = await Promise.all([
      // off until the founder decides: Google's terms do not allow Gemini as part of an app that under-18s are likely to use
      process.env.GEMINI_FREE_SOLVER === "on" ? geminiKeyIsFree() : { free: false, why: "switched off (GEMINI_FREE_SOLVER)" },
      freeRequestsLeft(),
    ]);
    gemini = google.free;
    if (!gemini) console.info(`[jee-solutions] Gemini not used: ${google.why}`);
    openRouter = left !== null ? left >= FREE_RESERVE + 4 : (await callsToday(db, FREE_BACKGROUND)) < FREE_CALLS_A_DAY;
    if (!gemini && !openRouter) return { ...out, stopped: `free AI requests for today are used (OpenRouter ${left ?? "?"} left, kept for the founder; Gemini: ${google.why || "ok"})` };
  }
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
    ...failed.flatMap((f) => (f.detail?.q && (free || !f.detail.free) ? [f.detail.q] : []))]);
  const todo: Row[] = questions
    .filter((q) => !skip.has(q.id) && !jeeSolution(q.id) && q.diagram_path)
    .map((q) => ({ id: q.id, subject: q.subject_id, chapter: q.chapter_id, path: q.diagram_path, answer: q.answer, numeric: q.answer_numeric, multi: q.answer_multi }))
    .filter((q) => keyText(q))
    .sort((a, b) => b.id.localeCompare(a.id));
  out.remaining = todo.length;
  let model = process.env.LLM_MODEL ?? null;
  let solver = budgetedLLM("jee-solutions", db, free ? freePictureLLM(freePictureOrder({ gemini, openRouter })) : getLLM());
  let checker = budgetedLLM("jee-solutions-check", db, getLLM());
  if (free) {
    solver = timed(solver, FREE_SOLVE_MS, (m) => (model = m));
    checker = {
      complete: (req) => {
        const order = freePictureOrder({ gemini, openRouter, check: true, not: model ?? undefined });
        if (!order.length) throw new Error("503 no second free model left to check");
        return timed(budgetedLLM("jee-solutions-check", db, freePictureLLM(order)), FREE_CHECK_MS).complete(req);
      },
    };
  }

  for (const q of free ? todo.slice(0, 1) : todo) {
    if (Date.now() - started > DEADLINE_MS) break;
    if (lowYield(out.solved + out.failed, out.solved)) {
      out.stopped = `solutions pass too rarely (${out.solved} of ${out.solved + out.failed}); stopped to protect the budget`;
      break;
    }
    if (!free && !(await nightCallsLeft(db))) {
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
      await db.from("agent_events").insert({ student_id: null, agent: "jee-solutions", action: "failed", detail: { q: q.id, why: why.slice(0, 200), ...(free ? { free: true, model } : {}) } });
    }
    out.remaining--;
  }
  return out;
}
