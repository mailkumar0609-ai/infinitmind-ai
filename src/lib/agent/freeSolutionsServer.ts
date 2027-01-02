import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { solveBatch, type BatchItem } from "@/lib/agents/batchSolver";
import { keyText, type OfficialKey } from "@/lib/agents/jeeSolver";
import { TRANSIENT } from "@/lib/agents/solutions";
import { pageAll } from "@/lib/db/pageAll";
import { jeeSolution } from "@/lib/jee/solutions";
import { FREE_PICTURE_MODELS, GEMINI_FREE_LIGHT, GEMINI_FREE_STRONG, freePictureLLM, freeRequestsLeft, geminiKeyIsFree, type LLMProvider } from "@/lib/llm";
import { BudgetExceeded, FREE_BACKGROUND, budgetedLLM, callsToday } from "@/lib/llmBudget";
import { NCERT_PASSAGE_MIN_SCORE } from "@/lib/report";
import { siteUrl } from "@/lib/publicTopics";
import { getSupabaseAdminServer } from "@/lib/supabaseServer";

/**
 * Explanations for official questions on the free AI models (founder, 2027-01-02), several questions per request, every
 * 10 minutes: NEET as text, JEE as pictures. Only official questions are sent, never anything about a student.
 * Google's free tier counts requests per model and day (20 for each strong model, about 500 for Flash-Lite), OpenRouter
 * about 50 for the whole account; FREE_RESERVE of those stay for the founder's own trials.
 * Solver and checker are always two different models.
 */
export type SolveExam = "neet" | "jee";
const BATCH: Record<SolveExam, number> = { neet: 15, jee: 6 };
/** Pictures in one batch: pictures make a request heavy. */
const MAX_PICTURES: Record<SolveExam, number> = { neet: 4, jee: 6 };
const MAX_TRIES = 2;
const RETRY_AFTER_DAYS = 60;
const FREE_RESERVE = 15;
const FREE_CALLS_A_DAY = 30; // used only when OpenRouter does not tell what is left
const SOLVE_MS = 165_000;
const CHECK_MS = 110_000;
/** agent_events.agent per exam; the JEE name is the one of the first version, so its tries still count. */
const AGENT: Record<SolveExam, string> = { neet: "neet-solutions", jee: "jee-solutions" };

/** NEET questions are solved by the light model and read by a strong one; JEE the other way round. */
export function modelOrder(exam: SolveExam, role: "solve" | "check", has: { gemini: boolean; openRouter: boolean }, not?: string): string[] {
  const strong = has.gemini ? GEMINI_FREE_STRONG : [];
  const light = has.gemini ? [GEMINI_FREE_LIGHT] : [];
  // the first OpenRouter model answers in seconds; the others can take minutes, so they come last
  const [quick, ...slow] = has.openRouter ? FREE_PICTURE_MODELS : [];
  const order = [...((exam === "neet") === (role === "solve") ? [...light, quick, ...strong] : [...strong, quick, ...light]), ...slow].filter((m): m is string => !!m);
  return order.filter((m) => m !== not);
}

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

interface Row {
  id: string;
  stem_en: string;
  diagram_path: string | null;
  picture_only: boolean;
  answer: string | null;
  answer_numeric: string | null;
  answer_multi: string | null;
}

const key = (q: Row): OfficialKey => ({ answer: q.answer, numeric: q.answer_numeric, multi: q.answer_multi });

export async function freeServices(db: SupabaseClient = getSupabaseAdminServer()) {
  const [google, left] = await Promise.all([process.env.GEMINI_FREE_SOLVER === "on" ? geminiKeyIsFree() : { free: false, why: "switched off (GEMINI_FREE_SOLVER)" }, freeRequestsLeft()]);
  const openRouter = left !== null ? left >= FREE_RESERVE + 6 : (await callsToday(db, FREE_BACKGROUND)) < FREE_CALLS_A_DAY;
  return { gemini: google.free, openRouter, note: `Gemini: ${google.free ? "ok" : google.why}; OpenRouter: ${left ?? "?"} left today` };
}

export async function runFreeSolutions(exam: SolveExam, has: { gemini: boolean; openRouter: boolean; note: string }, db: SupabaseClient = getSupabaseAdminServer()) {
  const out = { solved: 0, failed: 0, remaining: 0, solver: "", checker: "", stopped: "" };
  if (!has.gemini && !has.openRouter) return { ...out, stopped: `free AI requests for today are used (${has.note})` };
  const agent = AGENT[exam];
  const [questions, explained, tries, passages] = await Promise.all([
    pageAll<Row>((a, b) => db.from("questions").select("id, stem_en, diagram_path, picture_only, answer, answer_numeric, answer_multi").in("exam", exam === "neet" ? ["neet"] : ["jee-main", "jee-advanced"]).eq("status", "approved").neq("key_status", "disputed").order("id").range(a, b)),
    pageAll<{ question_id: string }>((a, b) => db.from("question_explanations").select("question_id").eq("lang", "en").order("question_id").range(a, b)),
    pageAll<{ detail: { q?: string } | null }>((a, b) => db.from("agent_events").select("id, detail").eq("agent", agent).eq("action", "failed").gte("created_at", new Date(Date.now() - RETRY_AFTER_DAYS * 86_400_000).toISOString()).order("id").range(a, b)),
    exam === "neet" ? pageAll<{ question_id: string }>((a, b) => db.from("question_chunks").select("question_id, chunk_id").gte("score", NCERT_PASSAGE_MIN_SCORE).order("question_id").order("chunk_id").range(a, b)) : [],
  ]);
  const done = new Set(explained.map((e) => e.question_id));
  const tried = new Map<string, number>();
  for (const e of tries) if (e.detail?.q) tried.set(e.detail.q, (tried.get(e.detail.q) ?? 0) + 1);
  const hasPassage = new Set(passages.map((p) => p.question_id));
  // never tried before tried once; nothing to read before an NCERT passage to read; newest papers first
  const rank = (q: Row) => (tried.get(q.id) ?? 0) * 2 + (hasPassage.has(q.id) ? 1 : 0);
  const year = (id: string) => Number(id.match(/^(\d{4})_/)?.[1] ?? 0); // NCERT Exemplar and original questions after the papers
  const todo = questions
    .filter((q) => !done.has(q.id) && (tried.get(q.id) ?? 0) < MAX_TRIES && !jeeSolution(q.id) && q.answer !== "BONUS" && keyText(key(q)) && (!q.picture_only || q.diagram_path))
    .sort((a, b) => rank(a) - rank(b) || year(b.id) - year(a.id) || b.id.localeCompare(a.id));
  out.remaining = todo.length;
  let pictures = 0;
  const batch = todo.filter((q) => !q.diagram_path || ++pictures <= MAX_PICTURES[exam]).slice(0, BATCH[exam]);
  if (!batch.length) return { ...out, stopped: "every question has an explanation or was tried twice" };

  try {
    const { data: options } = exam === "neet" ? await db.from("question_options").select("question_id, label, text_en").in("question_id", batch.map((q) => q.id)).order("label") : { data: [] };
    const items: BatchItem[] = await Promise.all(
      batch.map(async (q) => {
        let image: BatchItem["image"];
        if (q.diagram_path) {
          const res = await fetch(`${siteUrl()}/${q.diagram_path.replace(/^\/+/, "")}`);
          if (!res.ok) throw new Error(`503 picture not reachable (${res.status}) ${q.id}`);
          image = { mediaType: q.diagram_path.endsWith(".webp") ? "image/webp" : q.diagram_path.endsWith(".png") ? "image/png" : "image/jpeg", data: Buffer.from(await res.arrayBuffer()).toString("base64") };
        }
        const text = q.picture_only ? "The whole question is in the picture." : [q.stem_en, ...(options ?? []).filter((o) => o.question_id === q.id).map((o) => `(${o.label}) ${o.text_en}`)].join("\n");
        return { id: q.id, text, image, key: key(q) };
      }),
    );
    const purpose = agent;
    const solver = timed(budgetedLLM(purpose, db, freePictureLLM(modelOrder(exam, "solve", has))), SOLVE_MS, (m) => (out.solver = m));
    const checker: LLMProvider = {
      complete: (req) => {
        const order = modelOrder(exam, "check", has, out.solver);
        if (!order.length) throw new Error("503 no second free model left to check");
        return timed(budgetedLLM(`${purpose}-check`, db, freePictureLLM(order)), CHECK_MS, (m) => (out.checker = m)).complete(req);
      },
    };
    const results = await solveBatch(items, { solver, checker });
    const rows = [];
    const failures = [];
    for (const q of batch) {
      const r = results.get(q.id)!;
      if (r.ok) rows.push({ question_id: q.id, lang: "en", answer: keyText(key(q)), body: r.body, sources: [], model: out.solver, checked_by: "official-key", reports: 0, withdrawn_at: null });
      else failures.push({ student_id: null, agent, action: "failed", detail: { q: q.id, why: r.why.slice(0, 200), free: true, model: out.solver, checker: out.checker } });
    }
    // a whole batch without one usable answer is a broken reply, not ten bad questions
    if (!rows.length && failures.every((f) => f.detail.why === "no usable solution")) return { ...out, stopped: "the reply could not be read; continues next run" };
    if (rows.length) {
      const { error } = await db.from("question_explanations").upsert(rows, { onConflict: "question_id,lang", ignoreDuplicates: true });
      if (error) throw new Error(`503 not saved: ${error.message}`);
    }
    if (failures.length) await db.from("agent_events").insert(failures);
    out.solved = rows.length;
    out.failed = failures.length;
    out.remaining -= rows.length;
  } catch (e) {
    const why = (e as Error).message;
    if (!(e instanceof BudgetExceeded) && !TRANSIENT.test(why) && !why.startsWith("LLM request failed")) throw e;
    out.stopped = `AI service busy; continues next run (${why.slice(0, 160)})`;
  }
  return out;
}
