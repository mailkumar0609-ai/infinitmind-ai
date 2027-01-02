import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { getSupabaseAdminServer } from "@/lib/supabaseServer";
import { GEMINI_FREE_LIGHT, GEMINI_FREE_LIGHT2, GEMMA_FREE, freePictureLLM, withinRun, freeTestModel, geminiKeyIsFree, llmConfigured, type LLMProvider } from "@/lib/llm";
import { budgetedLLM, callsToday } from "@/lib/llmBudget";
import { fastLLM } from "@/lib/rag/server";
import { flag } from "@/lib/ops";
import { JEE_NOTES } from "@/content/jee";
import { noteItems } from "@/lib/jee/noteHindi";
import { pageAll } from "@/lib/db/pageAll";
import {
  backCheckRequest,
  batches,
  checkTranslation,
  parseBackCheck,
  parseTranslations,
  sourceHash,
  translateRequest,
  type TranslateItem,
  type TranslateKind,
} from "@/lib/agents/translator";

/**
 * Hindi for English content (translator.ts has the checks). Read paths only read the cache (`cachedHindi`); the AI runs
 * in the background: when a Hindi-medium student opens a test, a report or a sheet (`after()`), and each night for
 * the question bank (`runTranslationsAtNight`, its own allowance TRANSLATE_NIGHT_CALLS so it never starves the other
 * night jobs). A text that fails a check is remembered as failed for that English and not tried again.
 */
export const DEFAULT_TRANSLATE_NIGHT_CALLS = 40;
const nightAllowance = () => {
  const n = Number(process.env.TRANSLATE_NIGHT_CALLS);
  return Number.isFinite(n) && n >= 0 ? n : DEFAULT_TRANSLATE_NIGHT_CALLS;
};

/** Approved Hindi for these items whose English has not changed since. */
export async function cachedHindi(db: SupabaseClient, kind: TranslateKind, items: TranslateItem[]): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  if (!items.length) return out;
  const hash = new Map(items.map((i) => [i.id, sourceHash(i.text)]));
  for (let k = 0; k < items.length; k += 300) {
    const { data } = await db.from("translations").select("ref_id, source_hash, text").eq("kind", kind).eq("lang", "hi").eq("status", "approved").in("ref_id", items.slice(k, k + 300).map((i) => i.id));
    for (const r of data ?? []) if (hash.get(r.ref_id as string) === r.source_hash && r.text) out.set(r.ref_id as string, r.text as string);
  }
  return out;
}

/** Items with no row (approved or failed) for their current English. */
async function missing(db: SupabaseClient, kind: TranslateKind, items: TranslateItem[]): Promise<TranslateItem[]> {
  const done = new Set<string>();
  for (let k = 0; k < items.length; k += 300) {
    const { data } = await db.from("translations").select("ref_id, source_hash").eq("kind", kind).eq("lang", "hi").in("ref_id", items.slice(k, k + 300).map((i) => i.id));
    for (const r of data ?? []) done.add(`${r.ref_id}|${r.source_hash}`);
  }
  return items.filter((i) => !done.has(`${i.id}|${sourceHash(i.text)}`));
}

/** A text with no English words to translate (a formula, a number, a name of one word) is its own Hindi. */
const nothingToTranslate = (s: string) => (s.match(/[A-Za-z]{3,}/g) ?? []).length < 2;

export interface TranslateRun {
  approved: number;
  failed: number;
  calls: number;
  stopped: string;
}

/**
 * Translates the missing items (writer + code checks + a second AI), saving every result. `maxCalls` caps the AI calls
 * of this run (writer and checker both count).
 */
export async function translateItems(
  db: SupabaseClient,
  kind: TranslateKind,
  items: TranslateItem[],
  opts: { purpose: string; maxCalls?: number; writer?: LLMProvider; checker?: LLMProvider } = { purpose: "translate" },
): Promise<TranslateRun> {
  const run: TranslateRun = { approved: 0, failed: 0, calls: 0, stopped: "" };
  const todo = await missing(db, kind, items.filter((i) => i.text.trim()));
  if (!todo.length) return run;
  const save = (rows: { ref_id: string; source_hash: string; text: string | null; status: "approved" | "failed"; why: string | null }[]) =>
    rows.length ? db.from("translations").upsert(rows.map((r) => ({ ...r, kind, lang: "hi", model: process.env.LLM_MODEL ?? null, created_at: new Date().toISOString() })), { onConflict: "kind,ref_id,lang" }) : null;
  // trivial ones need no AI
  const trivial = todo.filter((i) => nothingToTranslate(i.text));
  await save(trivial.map((i) => ({ ref_id: i.id, source_hash: sourceHash(i.text), text: i.text, status: "approved", why: null })));
  run.approved += trivial.length;
  const rest = todo.filter((i) => !nothingToTranslate(i.text));
  if (!rest.length) return run;
  if (!llmConfigured() || (await flag("ai_saver", db)).on) {
    run.stopped = "AI off or saver on";
    return run;
  }
  const writer = opts.writer ?? fastLLM(opts.purpose);
  const checker = opts.checker ?? fastLLM(`${opts.purpose}-check`);
  for (const batch of batches(rest)) {
    if (opts.maxCalls !== undefined && run.calls + 2 > opts.maxCalls) {
      run.stopped = "allowance used";
      break;
    }
    try {
      run.calls++;
      const reply = await writer.complete(translateRequest(batch, kind));
      const hi = parseTranslations(reply.text, batch.map((b) => b.id));
      const why = new Map<string, string | null>(batch.map((b) => [b.id, hi.has(b.id) ? checkTranslation(b.text, hi.get(b.id)!) : "missing"]));
      const passed = batch.filter((b) => why.get(b.id) === null);
      if (passed.length) {
        run.calls++;
        const verdict = parseBackCheck((await checker.complete(backCheckRequest(passed.map((b) => ({ id: b.id, en: b.text, hi: hi.get(b.id)! }))))).text, passed.map((b) => b.id));
        for (const [id, v] of verdict) why.set(id, v);
      }
      await save(
        batch.map((b) => {
          const w = why.get(b.id) ?? null;
          return { ref_id: b.id, source_hash: sourceHash(b.text), text: w === null ? hi.get(b.id)! : null, status: w === null ? "approved" : "failed", why: w };
        }),
      );
      for (const b of batch) {
        if (why.get(b.id) === null) run.approved++;
        else run.failed++;
      }
    } catch (e) {
      // busy or out of quota: nothing saved for this batch, it is tried again later
      run.stopped = (e as Error).message.slice(0, 120);
      break;
    }
  }
  return run;
}

/**
 * Questions: the stem and every option must pass before the Hindi is written to the question (a half-Hindi question
 * is not shown). Written to questions.stem_hi / question_options.text_hi, marked stem_hi_source = 'ai'.
 */
export async function translateQuestions(db: SupabaseClient, ids: string[], opts: { purpose: string; maxCalls?: number; writer?: LLMProvider; checker?: LLMProvider }): Promise<TranslateRun> {
  const total: TranslateRun = { approved: 0, failed: 0, calls: 0, stopped: "" };
  if (!ids.length) return total;
  const { data } = await db.from("questions").select("id, stem_en, stem_hi, question_options(label, text_en, text_hi)").in("id", ids).is("stem_hi", null);
  const qs = (data ?? []) as { id: string; stem_en: string | null; question_options: { label: string; text_en: string | null }[] }[];
  if (!qs.length) return total;
  const stems = qs.filter((q) => q.stem_en).map((q) => ({ id: q.id, text: q.stem_en! }));
  const a = await translateItems(db, "question", stems, opts);
  // options only for questions whose stem made it (a stem that failed would leave the options unused)
  const stemHi = await cachedHindi(db, "question", stems);
  const options = qs.filter((q) => stemHi.has(q.id)).flatMap((q) => q.question_options.filter((o) => o.text_en).map((o) => ({ id: `${q.id}:${o.label}`, text: o.text_en! })));
  const b = a.stopped ? { approved: 0, failed: 0, calls: 0, stopped: a.stopped } : await translateItems(db, "option", options, { ...opts, maxCalls: opts.maxCalls === undefined ? undefined : opts.maxCalls - a.calls });
  Object.assign(total, { approved: a.approved + b.approved, failed: a.failed + b.failed, calls: a.calls + b.calls, stopped: b.stopped });
  const optHi = await cachedHindi(db, "option", options);
  for (const q of qs) {
    const st = stemHi.get(q.id);
    const opt = q.question_options.filter((o) => o.text_en).map((o) => ({ label: o.label, hi: optHi.get(`${q.id}:${o.label}`) }));
    if (!st || opt.some((o) => !o.hi)) continue;
    for (const o of opt) await db.from("question_options").update({ text_hi: o.hi }).eq("question_id", q.id).eq("label", o.label);
    await db.from("questions").update({ stem_hi: st, stem_hi_source: "ai" }).eq("id", q.id).is("stem_hi", null);
  }
  return total;
}

/** Hindi student opened a test: its questions without Hindi, translated now (in the background of that request). */
export async function translateAttemptQuestions(attemptId: string, db: SupabaseClient = getSupabaseAdminServer()): Promise<TranslateRun | null> {
  const { data: at } = await db.from("attempts").select("test_id").eq("id", attemptId).maybeSingle();
  if (!at) return null;
  const { data } = await db.from("test_questions").select("question_id, questions!inner(stem_hi)").eq("test_id", at.test_id).is("questions.stem_hi", null);
  const ids = (data ?? []).map((r) => r.question_id as string);
  return translateQuestions(db, ids, { purpose: "translate-live" });
}

/** Worked solutions: an approved English solution becomes a Hindi solution row (same answer, same sources). */
export async function translateSolutions(questionIds: string[], db: SupabaseClient = getSupabaseAdminServer(), opts: { purpose: string; maxCalls?: number; writer?: LLMProvider; checker?: LLMProvider } = { purpose: "translate-live" }): Promise<TranslateRun | null> {
  if (!questionIds.length) return null;
  const { data: en } = await db.from("question_explanations").select("question_id, answer, body, sources, checked_by").eq("lang", "en").is("withdrawn_at", null).in("question_id", questionIds);
  const { data: hi } = await db.from("question_explanations").select("question_id").eq("lang", "hi").in("question_id", questionIds);
  const have = new Set((hi ?? []).map((r) => r.question_id as string));
  const rows = (en ?? []).filter((r) => !have.has(r.question_id as string));
  if (!rows.length) return null;
  const items = rows.map((r) => ({ id: r.question_id as string, text: r.body as string }));
  const run = await translateItems(db, "solution", items, opts);
  const done = await cachedHindi(db, "solution", items);
  const upserts = rows
    .filter((r) => done.has(r.question_id as string))
    .map((r) => ({ question_id: r.question_id, lang: "hi", answer: r.answer, body: done.get(r.question_id as string), sources: r.sources, model: process.env.LLM_MODEL ?? null, checked_by: `translated:${r.checked_by ?? ""}`.slice(0, 120), reports: 0, withdrawn_at: null }));
  if (upserts.length) await db.from("question_explanations").upsert(upserts, { onConflict: "question_id,lang" });
  return run;
}

/** Night: the question bank, newest papers and questions students meet most first, inside its own allowance. */
export async function runTranslationsAtNight(db: SupabaseClient = getSupabaseAdminServer(), perRun = 8): Promise<TranslateRun> {
  if (freeTestModel()) return runFreeTranslations(db);
  // founder decision 2026-11-09: paid credit is not for this job. It runs on free models, or when PAID_NIGHT_JOBS=on.
  if (process.env.PAID_NIGHT_JOBS !== "on") return { approved: 0, failed: 0, calls: 0, stopped: "paused: free models are off" };
  // a run every 10 minutes at night (migration 0055), a few calls each so it ends well inside the 300 s limit
  const left = Math.min(perRun, nightAllowance() - (await callsToday(db, ["translate", "translate-check"])));
  if (left < 2) return { approved: 0, failed: 0, calls: 0, stopped: "night translation allowance used" };
  // questions in tests of Hindi-medium students first, then the newest papers
  const { data: hiStudents } = await db.from("profiles").select("id").eq("preferred_language", "hi").limit(500);
  let first: string[] = [];
  if (hiStudents?.length) {
    const { data: tests } = await db.from("attempts").select("test_id").in("student_id", hiStudents.map((s) => s.id as string)).order("started_at", { ascending: false }).limit(50);
    if (tests?.length) {
      const { data: tq } = await db.from("test_questions").select("question_id, questions!inner(stem_hi, status)").in("test_id", [...new Set(tests.map((t) => t.test_id as string))]).is("questions.stem_hi", null).eq("questions.status", "approved").limit(200);
      first = (tq ?? []).map((r) => r.question_id as string);
    }
  }
  const { data: bank } = await db.from("questions").select("id, papers(year)").eq("exam", "neet").eq("status", "approved").is("stem_hi", null).limit(1000);
  const year = (r: { papers: unknown }) => (r.papers as { year?: number } | null)?.year ?? 0;
  const rest = (bank ?? []).sort((a, b) => year(b) - year(a)).map((r) => r.id as string);
  const ids = [...new Set([...first, ...rest])].slice(0, 6 * left);
  return translateQuestions(db, ids, { purpose: "translate", maxCalls: left });
}

/** Of the light model's 500 free requests a day; the rest is for explanations and difficulty. */
const FREE_TRANSLATE_CALLS = 400;
/** Calls in one run (writer + checker). */
const FREE_PER_RUN = 8;

/**
 * Hindi on Gemini's free light model (official questions and our own notes only, never a student's text): explanations first, then
 * the JEE notes, then the question bank. The same code checks and the same second reading as with the paid model.
 */
export async function runFreeTranslations(db: SupabaseClient = getSupabaseAdminServer()): Promise<TranslateRun> {
  const total: TranslateRun = { approved: 0, failed: 0, calls: 0, stopped: "" };
  if (process.env.GEMINI_FREE_SOLVER !== "on" || !(await geminiKeyIsFree()).free) return { ...total, stopped: "free Gemini not available" };
  const allowed = Math.min(FREE_PER_RUN, FREE_TRANSLATE_CALLS - (await callsToday(db, ["translate", "translate-check"])));
  const began = Date.now();
  const inTime = (order: string[]) => withinRun(freePictureLLM(order), 100_000 - (Date.now() - began), 60_000);
  const opts = () => ({
    purpose: "translate",
    maxCalls: allowed - total.calls,
    writer: budgetedLLM("translate", db, inTime([GEMINI_FREE_LIGHT2, GEMINI_FREE_LIGHT])),
    checker: budgetedLLM("translate-check", db, inTime([...GEMMA_FREE, GEMINI_FREE_LIGHT])),
  });
  const add = (r: TranslateRun | null) => {
    if (!r) return;
    total.approved += r.approved;
    total.failed += r.failed;
    total.calls += r.calls;
    if (r.stopped !== "allowance used") total.stopped = r.stopped;
  };
  const open = () => !total.stopped && allowed - total.calls >= 2;
  if (!open()) return { ...total, stopped: "today's share is used" };
  const [en, hi, failed] = await Promise.all([
    pageAll<{ question_id: string }>((a, b) => db.from("question_explanations").select("question_id").eq("lang", "en").is("withdrawn_at", null).order("question_id").range(a, b)),
    pageAll<{ question_id: string }>((a, b) => db.from("question_explanations").select("question_id").eq("lang", "hi").order("question_id").range(a, b)),
    pageAll<{ ref_id: string }>((a, b) => db.from("translations").select("ref_id").eq("kind", "solution").eq("status", "failed").order("ref_id").range(a, b)),
  ]);
  const skip = new Set([...hi.map((r) => r.question_id), ...failed.map((r) => r.ref_id)]);
  add(await translateSolutions(en.map((r) => r.question_id).filter((id) => !skip.has(id)).slice(-24), db, opts()));
  if (open()) add(await translateItems(db, "note", JEE_NOTES.flatMap(noteItems), opts()));
  if (open()) {
    const { data: bank } = await db.from("questions").select("id").eq("exam", "neet").eq("status", "approved").is("stem_hi", null).order("id", { ascending: false }).limit(300);
    add(await translateQuestions(db, (bank ?? []).map((r) => r.id as string), opts()));
  }
  return total;
}
