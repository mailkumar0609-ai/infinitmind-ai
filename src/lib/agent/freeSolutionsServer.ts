import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { checkItems, solveItems, type BatchItem } from "@/lib/agents/batchSolver";
import { keyText, type OfficialKey } from "@/lib/agents/jeeSolver";
import { TRANSIENT } from "@/lib/agents/solutions";
import { pageAll } from "@/lib/db/pageAll";
import { jeeSolution } from "@/lib/jee/solutions";
import { FREE_PICTURE_MODELS, GEMINI_FREE_LIGHT, GEMINI_FREE_LIGHT2, GEMINI_FREE_STRONG, GEMMA_FREE, freePictureLLM, freeRequestsLeft, geminiKeyIsFree, type LLMProvider } from "@/lib/llm";
import { BudgetExceeded, FREE_BACKGROUND, budgetedLLM, callsToday } from "@/lib/llmBudget";
import { NCERT_PASSAGE_MIN_SCORE } from "@/lib/report";
import { siteUrl } from "@/lib/publicTopics";
import { getSupabaseAdminServer } from "@/lib/supabaseServer";

/**
 * Explanations for official questions on the free AI models (founder, 2027-01-02), several questions per request, every
 * 10 minutes: NEET as text, JEE as pictures. Only official questions are sent, never anything about a student.
 * Google's free tier counts requests per model and day (20 for each strong model, about 500 for Flash-Lite), OpenRouter
 * about 50 for the whole account; FREE_RESERVE of those stay for the founder's own trials.
 * Solver and checker are always two different models, and two separate steps (2027-01-02): a solved question waits in
 * explanation_drafts, so a slow checker no longer throws finished work away.
 */
export type SolveExam = "neet" | "jee";
const BATCH: Record<SolveExam, { solve: number; check: number }> = { neet: { solve: 10, check: 14 }, jee: { solve: 6, check: 8 } };
/** Pictures in one batch: pictures make a request heavy. */
const MAX_PICTURES: Record<SolveExam, number> = { neet: 3, jee: 8 };
const MAX_TRIES = 3;
const RETRY_AFTER_DAYS = 60;
const FREE_RESERVE = 15;
const FREE_CALLS_A_DAY = 30; // used only when OpenRouter does not tell what is left
/** All steps of a run go side by side, so each may use most of the platform's 300 s. */
const STEP_MS = 200_000;
const MODEL_MS = 75_000;
/** A second round starts only when the first was quick. */
const ROUND_BEFORE_MS = 80_000;
const ROUNDS = 2;
/** Drafts waiting for the checker: with more than this the solver rests, because checks are the narrow part. */
const MAX_WAITING = 120;
/** agent_events.agent per exam; the JEE name is the one of the first version, so its tries still count. */
const AGENT: Record<SolveExam, string> = { neet: "neet-solutions", jee: "jee-solutions" };

/**
 * A light Gemini model solves (the two take turns, each has its own allowance); in every third JEE run a strong one does.
 * The result is read by one strong Gemini model, another one each time, and if that is busy by Gemma, which belongs to another family.
 */
export function modelOrder(exam: SolveExam, role: "solve" | "check", has: { gemini: boolean; openRouter: boolean }, not?: string, turn = 0): string[] {
  const strong = has.gemini ? [GEMINI_FREE_STRONG[turn % GEMINI_FREE_STRONG.length]] : [];
  const light = has.gemini ? (turn % 2 ? [GEMINI_FREE_LIGHT2, GEMINI_FREE_LIGHT] : [GEMINI_FREE_LIGHT, GEMINI_FREE_LIGHT2]) : [];
  const gemma = has.gemini ? GEMMA_FREE : [];
  // the first OpenRouter model answers in seconds; the others can take minutes, so they come last
  const [quick, ...slow] = has.openRouter ? FREE_PICTURE_MODELS : [];
  const strongFirst = exam === "jee" && turn % 3 === 2;
  const order = [...(role === "solve" ? [...(strongFirst ? strong : []), ...light, quick] : [...strong, ...gemma, quick]), ...slow].filter((m): m is string => !!m);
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

type Has = { gemini: boolean; openRouter: boolean; note: string };
const EXAMS: Record<SolveExam, string[]> = { neet: ["neet"], jee: ["jee-main", "jee-advanced"] };
const COLUMNS = "id, stem_en, diagram_path, picture_only, answer, answer_numeric, answer_multi";

/** The questions as the AI gets them: text, options and picture. */
async function toItems(exam: SolveExam, batch: Row[], db: SupabaseClient): Promise<BatchItem[]> {
  const { data: options } = exam === "neet" ? await db.from("question_options").select("question_id, label, text_en").in("question_id", batch.map((q) => q.id)).order("label") : { data: [] };
  return Promise.all(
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
}

/** Busy, out of quota or too slow: the next run goes on. Anything else is a bug and is thrown. */
function busy(e: unknown): string {
  const why = (e as Error).message;
  if (!(e instanceof BudgetExceeded) && !TRANSIENT.test(why) && !why.startsWith("LLM request failed")) throw e;
  return `AI service busy; continues next run (${why.slice(0, 160)})`;
}

const fitting = <T extends { diagram_path: string | null }>(rows: T[], size: number, maxPictures: number) => {
  let pictures = 0;
  return rows.filter((q) => !q.diagram_path || ++pictures <= maxPictures).slice(0, size);
};

/** Step 1: solve blind, keep what equals the official key as a draft. */
async function solveStep(exam: SolveExam, has: Has, turn: number, db: SupabaseClient) {
  const out = { drafted: 0, failed: 0, remaining: 0, solver: "", stopped: "" };
  const agent = AGENT[exam];
  const [questions, explained, drafts, tries, passages] = await Promise.all([
    pageAll<Row>((a, b) => db.from("questions").select(COLUMNS).in("exam", EXAMS[exam]).eq("status", "approved").neq("key_status", "disputed").order("id").range(a, b)),
    pageAll<{ question_id: string }>((a, b) => db.from("question_explanations").select("question_id").eq("lang", "en").order("question_id").range(a, b)),
    pageAll<{ question_id: string }>((a, b) => db.from("explanation_drafts").select("question_id").order("question_id").range(a, b)),
    pageAll<{ detail: { q?: string } | null }>((a, b) => db.from("agent_events").select("id, detail").eq("agent", agent).eq("action", "failed").gte("created_at", new Date(Date.now() - RETRY_AFTER_DAYS * 86_400_000).toISOString()).order("id").range(a, b)),
    exam === "neet" ? pageAll<{ question_id: string }>((a, b) => db.from("question_chunks").select("question_id, chunk_id").gte("score", NCERT_PASSAGE_MIN_SCORE).order("question_id").order("chunk_id").range(a, b)) : [],
  ]);
  const ids = new Set(questions.map((q) => q.id));
  const waiting = drafts.filter((d) => ids.has(d.question_id)).length;
  const done = new Set([...explained, ...drafts].map((e) => e.question_id));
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
  if (waiting >= MAX_WAITING) return { ...out, stopped: `${waiting} drafts wait for the checker` };
  const batch = fitting(todo, BATCH[exam].solve, MAX_PICTURES[exam]);
  if (!batch.length) return { ...out, stopped: "every question has an explanation or was tried three times" };
  try {
    const items = await toItems(exam, batch, db);
    const results = await solveItems(items, timed(budgetedLLM(agent, db, freePictureLLM(modelOrder(exam, "solve", has, undefined, turn))), STEP_MS, (m) => (out.solver = m)), MODEL_MS);
    const good = batch.flatMap((q) => {
      const r = results.get(q.id)!;
      return r.ok ? [{ question_id: q.id, body: r.body, answer: keyText(key(q)), model: out.solver }] : [];
    });
    const failures = batch.flatMap((q) => {
      const r = results.get(q.id)!;
      return r.ok ? [] : [{ student_id: null, agent, action: "failed", detail: { q: q.id, why: r.why.slice(0, 200), free: true, model: out.solver } }];
    });
    // a whole batch without one usable answer is a broken reply, not ten bad questions
    if (!good.length && failures.every((f) => f.detail.why === "no usable solution")) return { ...out, stopped: "the reply could not be read; continues next run" };
    if (good.length) {
      const { error } = await db.from("explanation_drafts").upsert(good, { onConflict: "question_id", ignoreDuplicates: true });
      if (error) throw new Error(`503 not saved: ${error.message}`);
    }
    if (failures.length) await db.from("agent_events").insert(failures);
    return { ...out, drafted: good.length, failed: failures.length, remaining: out.remaining - good.length };
  } catch (e) {
    return { ...out, stopped: busy(e) };
  }
}

/** Step 2: a model that did not write the drafts reads them; what it finds right goes live. */
async function checkStep(exam: SolveExam, has: Has, turn: number, db: SupabaseClient) {
  const out = { solved: 0, refused: 0, waiting: 0, checker: "", stopped: "" };
  type Draft = { question_id: string; body: string; answer: string; model: string; questions: Row };
  const { data, count } = await db
    .from("explanation_drafts")
    .select(`question_id, body, answer, model, questions!inner(${COLUMNS}, exam, status)`, { count: "exact" })
    .in("questions.exam", EXAMS[exam])
    .eq("questions.status", "approved")
    .order("created_at")
    .limit(40);
  const all = (data ?? []) as unknown as Draft[];
  out.waiting = count ?? all.length;
  // the key may have been corrected since the question was solved: such a draft is dropped and solved again
  const stale = all.filter((d) => d.answer !== keyText(key(d.questions))).map((d) => d.question_id);
  if (stale.length) await db.from("explanation_drafts").delete().in("question_id", stale);
  const fresh = all.filter((d) => !stale.includes(d.question_id));
  const batch = fitting(fresh.filter((d) => d.model === fresh[0].model).map((d) => ({ ...d, diagram_path: d.questions.diagram_path })), BATCH[exam].check, MAX_PICTURES[exam]);
  if (!batch.length) return out;
  try {
    const order = modelOrder(exam, "check", has, batch[0].model, turn);
    if (!order.length) return { ...out, stopped: "no second free model left to check" };
    const items = await toItems(exam, batch.map((d) => d.questions), db);
    const verdicts = await checkItems(items.map((item, i) => ({ item, body: batch[i].body })), timed(budgetedLLM(`${AGENT[exam]}-check`, db, freePictureLLM(order)), STEP_MS, (m) => (out.checker = m)), MODEL_MS);
    const good = batch.filter((d) => verdicts.get(d.question_id) === null);
    const bad = batch.filter((d) => typeof verdicts.get(d.question_id) === "string");
    if (good.length) {
      const rows = good.map((d) => ({ question_id: d.question_id, lang: "en", answer: d.answer, body: d.body, sources: [], model: d.model, checked_by: "official-key", reports: 0, withdrawn_at: null }));
      const { error } = await db.from("question_explanations").upsert(rows, { onConflict: "question_id,lang", ignoreDuplicates: true });
      if (error) throw new Error(`503 not saved: ${error.message}`);
    }
    if (bad.length) await db.from("agent_events").insert(bad.map((d) => ({ student_id: null, agent: AGENT[exam], action: "failed", detail: { q: d.question_id, why: `checker: ${verdicts.get(d.question_id)}`.slice(0, 200), free: true, model: d.model, checker: out.checker } })));
    // what the checker said nothing about stays a draft
    const settled = [...good, ...bad].map((d) => d.question_id);
    if (settled.length) await db.from("explanation_drafts").delete().in("question_id", settled);
    return { ...out, solved: good.length, refused: bad.length, waiting: out.waiting - settled.length };
  } catch (e) {
    return { ...out, stopped: busy(e) };
  }
}

export async function runFreeSolutions(exam: SolveExam, has: Has, db: SupabaseClient = getSupabaseAdminServer(), turn = Math.floor(Date.now() / 600_000)) {
  if (!has.gemini && !has.openRouter) return { stopped: `free AI requests for today are used (${has.note})` };
  const start = Date.now();
  const rounds = [];
  for (let i = 0; i < ROUNDS && (i === 0 || Date.now() - start < ROUND_BEFORE_MS); i++) {
    const t = turn * ROUNDS + i;
    const [solve, check] = await Promise.all([solveStep(exam, has, t, db), checkStep(exam, has, t + (exam === "jee" ? 3 : 0), db)]);
    rounds.push({ solve, check });
  }
  return { rounds };
}
