import "server-only";
import { after } from "next/server";
import { noteDoubt, notePhotoDoubt } from "@/lib/agent/doubtsServer";
import { getSupabaseAdminServer } from "@/lib/supabaseServer";
import { fastModel, freeTestModel, freeToughModel, getLLM, mayUseTestAi, llmConfigured, withFallback, withModel, type LLMProvider } from "@/lib/llm";
import { budgetedLLM, BudgetExceeded } from "@/lib/llmBudget";
import type { AiKind } from "@/config/content";
import { PLANS, type PlanId } from "@/config/plans";
import { getPlanState } from "@/lib/planServer";
import { CHAPTER_TEST_SIZES, getBuilderChapters } from "@/lib/tests/builder";
import { MINUTES_PER_QUESTION } from "@/config/neetPattern";
import type { Lang } from "@/lib/i18n";
import { searchPassages } from "./retrieve";
import { answerDoubt, cleanQuestion, TUTOR_MIN_CHARS } from "@/lib/agents/tutor";
import { answerMaths, MATHS_MAX_CHARS, sortDoubt, splitOptions, type MathsChapter, type MathsDeps, type MathsResult } from "@/lib/agents/mathsDoubt";
import { ncertPdfUrl } from "@/lib/ncertText";
import type { DepthPassage } from "@/lib/agents/grounded";
import { EXPLAIN_SOURCES, explainQuestion } from "@/lib/agents/explainer";
import { addDepthSources, numberSources, type Grounded, type Source } from "@/lib/agents/grounded";
import { cleanHistory, socraticTurn, type SocraticOutcome } from "@/lib/agents/socratic";
import { PHOTO_MAX_BYTES, PHOTO_TYPES, readPhoto, solveTranscription, solvePhoto, transcriptionFromEdit, type PhotoOutcome, type Transcription } from "@/lib/agents/photoDoubt";
import type { BankCandidate } from "@/lib/agents/questionMatch";
import { runStudyCoach } from "@/lib/agenticCoachServer";
import { photoTicket, spendTicket } from "@/lib/photoTicket";
import type { StudyStage } from "@/config/tracks";
import { planStudy, type StudyPlan } from "@/lib/agents/planner";

/**
 * Server side of the AI helpers. Callers (server actions) have already checked the student is signed in and may be
 * tracked (parental consent for under-18s). Here: the AI must be configured, the student must be under today's
 * limit, the monthly AI budget must not be spent, and every database read is scoped to that student.
 */

export type AiStatus = "ok" | "off" | "limit" | "plan" | "busy" | "invalid";

/** One use of today's allowance for the student's plan (src/config/plans.ts). "plan": the plan does not include it. */
/**
 * Testing accounts (env AI_UNLIMITED_EMAILS, comma-separated): no daily AI limit and every plan's features on. Real students
 * are never listed. The monthly token budget (LLM_MONTHLY_TOKEN_BUDGET) still applies as the cost safety stop.
 */
const unlimitedCache = new Map<string, boolean>();
export async function isUnlimitedTester(db: ReturnType<typeof getSupabaseAdminServer>, studentId: string): Promise<boolean> {
  const emails = (process.env.AI_UNLIMITED_EMAILS ?? "").toLowerCase().split(",").map((e) => e.trim()).filter(Boolean);
  if (emails.length === 0) return false;
  if (unlimitedCache.has(studentId)) return unlimitedCache.get(studentId)!;
  const { data } = await db.auth.admin.getUserById(studentId);
  const yes = emails.includes((data.user?.email ?? "").toLowerCase());
  unlimitedCache.set(studentId, yes);
  return yes;
}

export async function takeQuota(studentId: string, kind: AiKind): Promise<{ ok: true; plan: PlanId } | { ok: false; status: "limit" | "plan" | "off" }> {
  const db = getSupabaseAdminServer();
  if (freeTestModel()) {
    // the free test model is for the founder's own trials: AI is off for every other account
    const { data } = await db.auth.admin.getUserById(studentId);
    return mayUseTestAi(data.user?.email) ? { ok: true, plan: "pro" } : { ok: false, status: "off" };
  }
  if (await isUnlimitedTester(db, studentId)) return { ok: true, plan: "pro" };
  const { plan } = await getPlanState(db, studentId);
  const limit = PLANS[plan].limits[kind];
  if (limit <= 0) return { ok: false, status: "plan" };
  const { data, error } = await db.rpc("bump_ai_usage", { p_student: studentId, p_kind: kind, p_limit: limit });
  return !error && typeof data === "number" && data > 0 ? { ok: true, plan } : { ok: false, status: "limit" };
}

/** The cheaper model for light jobs (fastModel: LLM_FAST_MODEL / LLM_CHECK_MODEL, else LLM_MODEL), budgeted. */
export function fastLLM(purpose: string): LLMProvider {
  return budgetedLLM(purpose, getSupabaseAdminServer(), withModel(getLLM(), fastModel()));
}

async function chapterNames(ids: string[], lang: Lang): Promise<Map<string, string>> {
  if (ids.length === 0) return new Map();
  const { data } = await getSupabaseAdminServer().from("chapters").select("id, name_en, name_hi").in("id", [...new Set(ids)]);
  return new Map((data ?? []).map((c) => [c.id as string, ((lang === "hi" && c.name_hi) || c.name_en) as string]));
}

export interface ShownSource extends Source {
  chapterName: string;
}

/** Beyond-NCERT passages (OpenStax, rule 6) for a doubt: keyword search, at least 3 shared words (migration 0038). */
function depthSearch(db: ReturnType<typeof getSupabaseAdminServer>) {
  return async (query: string): Promise<DepthPassage[]> => {
    const { data, error } = await db.rpc("search_depth", { p_query: query.slice(0, 500), p_limit: 3 });
    if (error) return [];
    return ((data ?? []) as { id: string; chapter_id: string; section: string | null; content: string; credit: string; url: string }[]).map((r) => ({
      id: r.id, chapterId: r.chapter_id, heading: r.section, content: r.content, credit: r.credit, url: r.url,
    }));
  };
}

const withNames = async (sources: Source[], lang: Lang): Promise<ShownSource[]> => {
  const names = await chapterNames(sources.map((s) => s.chapterId), lang);
  return sources.map((s) => ({ ...s, chapterName: names.get(s.chapterId) ?? s.chapterId }));
};

// ── 1. Doubt tutor ──────────────────────────────────────────────────────────────────────────────────────────────

export interface RelatedQuestion {
  id: string;
  year: number | null;
  stem: string;
}

export interface TutorView {
  status: AiStatus;
  outcome?: Grounded;
  sources?: ShownSource[];
  related?: RelatedQuestion[];
  /** a Mathematics doubt (JEE students): answered without NCERT passages, checked by a second solve */
  maths?: MathsResult;
  chapter?: MathsChapterLink | null;
}

export interface MathsChapterLink {
  id: string;
  name: string;
  /** the official NCERT chapter PDF */
  book: string | null;
}

// ── Mathematics (JEE students only) ─────────────────────────────────────────────────────────────────────────────

async function mathsChapters(db: ReturnType<typeof getSupabaseAdminServer>, lang: Lang): Promise<(MathsChapter & { shown: string })[]> {
  const { data } = await db.from("chapters").select("id, name_en, name_hi").like("id", "mat%").order("id");
  return (data ?? []).map((c) => ({ id: c.id as string, name: c.name_en as string, shown: ((lang === "hi" && c.name_hi) || c.name_en) as string }));
}

/** The answer when the doubt is Mathematics; "other" when it is no study doubt; null when it is science (NCERT tutor). */
async function mathsIfMaths(
  db: ReturnType<typeof getSupabaseAdminServer>,
  question: string,
  options: { label: string; text: string }[],
  lang: Lang,
  plan: PlanId | null,
): Promise<{ result: MathsResult; chapter: MathsChapterLink | null } | "other" | null> {
  const chapters = await mathsChapters(db, lang);
  const deps: MathsDeps = {
    llm: plan && PLANS[plan].fastTutor ? fastLLM("maths") : budgetedLLM("maths", db),
    checkLlm: budgetedLLM("maths-check", db),
    ...(freeToughModel() ? { tieLlm: budgetedLLM("maths-tie", db, withModel(getLLM(), freeToughModel())) } : {}),
    fastLlm: fastLLM("maths-sort"),
  };
  const started = Date.now();
  const triage = await sortDoubt(question, chapters, deps);
  if (triage.subject === "science") return null;
  if (triage.subject === "other") return "other";
  const result = await answerMaths(question, options, triage, lang, deps);
  console.info("maths doubt", result.kind, triage.form, `${Math.round((Date.now() - started) / 1000)}s`);
  const c = chapters.find((x) => x.id === result.chapterId);
  return { result, chapter: c ? { id: c.id, name: c.shown, book: ncertPdfUrl(c.id) ?? null } : null };
}

async function relatedQuestions(chunkIds: string[]): Promise<RelatedQuestion[]> {
  if (chunkIds.length === 0) return [];
  const db = getSupabaseAdminServer();
  const { data: links } = await db
    .from("question_chunks")
    .select("question_id, score")
    .in("chunk_id", chunkIds)
    .order("score", { ascending: false })
    .limit(30);
  const ids = [...new Set((links ?? []).map((l) => l.question_id as string))].slice(0, 15);
  if (ids.length === 0) return [];
  const { data: qs } = await db
    .from("questions")
    .select("id, stem_en, papers(year)")
    .in("id", ids)
    .eq("status", "approved")
    .limit(15);
  const byId = new Map((qs ?? []).map((q) => [q.id as string, q]));
  return ids
    .map((id) => byId.get(id))
    .filter((q): q is NonNullable<typeof q> => Boolean(q))
    .slice(0, 3)
    .map((q) => ({
      id: q.id as string,
      year: ((q.papers as unknown as { year: number } | null)?.year ?? null) as number | null,
      stem: String(q.stem_en ?? "").replace(/\s+/g, " ").slice(0, 220),
    }));
}

export async function askTutor(studentId: string, raw: string, lang: Lang, jee = false): Promise<TutorView> {
  // JEE problems are often longer, with their options typed in the same box
  const long = raw.replace(/\s+/g, " ").trim();
  const question = jee ? (long.length >= TUTOR_MIN_CHARS && long.length <= MATHS_MAX_CHARS ? long : null) : cleanQuestion(raw);
  if (!question) return { status: "invalid" };
  if (!llmConfigured()) return { status: "off" };
  const quota = await takeQuota(studentId, "tutor");
  if (!quota.ok) return { status: quota.status };
  const db = getSupabaseAdminServer();
  try {
    if (jee) {
      const split = splitOptions(question);
      const m = await mathsIfMaths(db, split.question, split.options, lang, quota.plan);
      if (m === "other") return { status: "ok", outcome: { kind: "off_topic" }, sources: [] };
      if (m) return { status: "ok", maths: m.result, chapter: m.chapter };
    }
    const r = await answerDoubt(question, lang, {
      llm: PLANS[quota.plan].fastTutor ? fastLLM("tutor") : budgetedLLM("tutor", db),
      queryLlm: fastLLM("tutor-query"),
      retrieveDepth: depthSearch(db),
      retrieve: async (keyword, meaning) => {
        const hits = await searchPassages(db, keyword, { meaningQuery: meaning, limit: 8 });
        return hits.map((h) => ({ id: h.id, chapterId: h.chapterId, heading: h.heading, content: h.content }));
      },
    });
    const sources = await withNames(r.sources, lang);
    const cited = r.outcome.kind === "answer" ? r.outcome.cited : [];
    const related = await relatedQuestions(sources.filter((s) => cited.includes(s.n)).map((s) => s.chunkId));
    // doubt follow-up: a related question comes in a later mission to check the doubt is clear (after the reply)
    if (r.outcome.kind === "answer") {
      const chunks = sources.filter((s) => cited.includes(s.n) && !s.credit).map((s) => s.chunkId);
      after(() => noteDoubt(studentId, "tutor", chunks));
    }
    return { status: "ok", outcome: r.outcome, sources, related };
  } catch (e) {
    if (e instanceof BudgetExceeded) return { status: "busy" };
    throw e;
  }
}

export interface SocraticView {
  status: AiStatus;
  outcome?: SocraticOutcome;
  sources?: ShownSource[];
}

/** One tutor turn of a guided (Socratic) conversation. Each student message uses one doubt from today's allowance. */
export async function askSocratic(studentId: string, rawHistory: unknown, lang: Lang): Promise<SocraticView> {
  const history = cleanHistory(rawHistory);
  // the first message may be a long, tough question (up to 1,500 characters; cleanHistory checks the limits)
  const question = history && history[0].text.length >= 8 ? history[0].text : null;
  if (!history || !question) return { status: "invalid" };
  if (!llmConfigured()) return { status: "off" };
  const quota = await takeQuota(studentId, "tutor");
  if (!quota.ok) return { status: quota.status };
  const db = getSupabaseAdminServer();
  try {
    const r = await socraticTurn(question, history, lang, {
      llm: fastLLM("socratic"),
      // tough questions (numericals, long ones) get the main model; its numbers are re-checked by code
      hardLlm: budgetedLLM("socratic-hard", db),
      queryLlm: fastLLM("socratic-query"),
      retrieveDepth: depthSearch(db),
      retrieve: async (keyword, meaning) => {
        const hits = await searchPassages(db, keyword, { meaningQuery: meaning, limit: 8 });
        return hits.map((h) => ({ id: h.id, chapterId: h.chapterId, heading: h.heading, content: h.content }));
      },
    });
    const cited = r.outcome.kind === "turn" ? r.outcome.cited : [];
    if (history.length === 1 && cited.length) {
      const chunks = r.sources.filter((x) => cited.includes(x.n) && !x.credit).map((x) => x.chunkId);
      after(() => noteDoubt(studentId, "socratic", chunks));
    }
    return { status: "ok", outcome: r.outcome, sources: await withNames(r.sources.filter((x) => cited.includes(x.n)), lang) };
  } catch (e) {
    if (e instanceof BudgetExceeded) return { status: "busy" };
    throw e;
  }
}

export interface PhotoView {
  status: AiStatus;
  chapter?: MathsChapterLink | null;
  outcome?: PhotoOutcome;
  sources?: ShownSource[];
}

/** Approved questions that contain the search words (at most 40). Only approved ones: drafts are never shown. */
export async function findBankCandidates(db: ReturnType<typeof getSupabaseAdminServer>, terms: string[]): Promise<BankCandidate[]> {
  const safe = terms.map((w) => w.replace(/[^a-z]/g, "")).filter((w) => w.length >= 3).slice(0, 4);
  if (safe.length === 0) return [];
  const { data } = await db
    .from("questions")
    .select("id, stem_en, answer, question_options(label, text_en)").eq("exam", "neet")
    .eq("status", "approved")
    .ilike("stem_en", `%${safe[0]}%`)
    .limit(40);
  return (data ?? []).map((q) => ({
    id: q.id as string,
    stem: String(q.stem_en ?? ""),
    answer: (q.answer as string | null) ?? null,
    options: ((q.question_options ?? []) as { label: string; text_en: string | null }[]).map((o) => ({ label: o.label, text: o.text_en ?? "" })),
  }));
}

/** Photo: step 1 of 2. Reads the picture and returns what was read, so the student can correct it. Uses one doubt. */
export interface PhotoReadView {
  status: AiStatus;
  transcription?: Transcription;
  reason?: "unreadable" | "off_topic";
  /** signed permission to solve this photo (PHOTO_SOLVES_PER_READ times within PHOTO_TICKET_MS), see photoTicket */
  ticket?: string;
}



function photoDeps(db: ReturnType<typeof getSupabaseAdminServer>, lang: Lang, mainLLM: LLMProvider) {
  return {
    llm: mainLLM,
    findCandidates: (terms: string[]) => findBankCandidates(db, terms),
    tutor: {
      llm: fastLLM("photo-tutor"),
      queryLlm: fastLLM("photo-query"),
      retrieveDepth: depthSearch(db),
      retrieve: async (keyword: string, meaning: string) => {
        const hits = await searchPassages(db, keyword, { meaningQuery: meaning, limit: 8 });
        return hits.map((h) => ({ id: h.id, chapterId: h.chapterId, heading: h.heading, content: h.content }));
      },
    },
  };
}

/** The model used for reading and solving photos (LLM_PHOTO_MODEL, falling back to the main model when busy). */
function photoLLM(db: ReturnType<typeof getSupabaseAdminServer>): LLMProvider {
  return budgetedLLM("photo", db, process.env.LLM_PHOTO_MODEL ? withFallback(withModel(getLLM(), process.env.LLM_PHOTO_MODEL), getLLM(), `photo:${process.env.LLM_PHOTO_MODEL}`) : getLLM());
}

export async function readPhotoForStudent(studentId: string, mediaType: string, base64: string, _lang: Lang, jee = false): Promise<PhotoReadView> {
  if (!(PHOTO_TYPES as readonly string[]).includes(mediaType) || !/^[A-Za-z0-9+/]+={0,2}$/.test(base64) || base64.length * 0.75 > PHOTO_MAX_BYTES) {
    return { status: "invalid" };
  }
  if (!llmConfigured()) return { status: "off" };
  const quota = await takeQuota(studentId, "tutor");
  if (!quota.ok) return { status: quota.status };
  const db = getSupabaseAdminServer();
  try {
    const r = await readPhoto({ mediaType: mediaType as (typeof PHOTO_TYPES)[number], data: base64 }, { llm: photoLLM(db) }, { maths: jee });
    if (!("question" in r)) return { status: "ok", reason: r.kind };
    return { status: "ok", transcription: r, ticket: photoTicket(studentId) };
  } catch (e) {
    if (e instanceof BudgetExceeded) return { status: "busy" };
    throw e;
  }
}

/** Photo: step 2 of 2. Solves the question the student checked. Does not use another doubt (the photo already did). */
export async function solveCheckedForStudent(studentId: string, ticket: string, question: string, optionsText: string, kind: "numerical" | "theory", lang: Lang, jee = false): Promise<PhotoView> {
  const t = transcriptionFromEdit(question, optionsText, kind);
  if (!t) return { status: "invalid" };
  if (!llmConfigured()) return { status: "off" };
  // no ticket (or used up / expired): this counts as a new doubt
  if (!spendTicket(ticket, studentId)) {
    const quota = await takeQuota(studentId, "tutor");
    if (!quota.ok) return { status: quota.status };
  }
  const db = getSupabaseAdminServer();
  try {
    if (jee) {
      const m = await mathsIfMaths(db, t.question, t.options, lang, null);
      if (m === "other") return { status: "ok", outcome: { kind: "off_topic" } };
      if (m) return { status: "ok", outcome: { kind: "maths", question: t.question, result: m.result }, chapter: m.chapter };
    }
    const outcome = await solveTranscription(t, lang, photoDeps(db, lang, photoLLM(db)));
    if (outcome.kind === "unverified") console.info("photo doubt unverified", outcome.reason ?? "");
    if (outcome.kind === "unverified") return { status: "ok", outcome: { kind: "unverified", question: outcome.question } };
    after(() => notePhotoDoubt(studentId, outcome));
    if (outcome.kind === "judged") {
      const cited = new Set(outcome.judged.items.flatMap((i) => i.cite));
      return { status: "ok", outcome, sources: await withNames(outcome.sources.filter((x) => cited.has(x.n)), lang) };
    }
    if (outcome.kind !== "theory") return { status: "ok", outcome };
    const cited = outcome.result.outcome.kind === "answer" ? outcome.result.outcome.cited : [];
    const shown = cited.length ? outcome.result.sources.filter((x) => cited.includes(x.n)) : outcome.result.sources.slice(0, 3);
    return { status: "ok", outcome, sources: await withNames(shown, lang) };
  } catch (e) {
    if (e instanceof BudgetExceeded) return { status: "busy" };
    throw e;
  }
}

/** A photographed question. The picture is processed in memory and never stored. One photo uses one doubt of today's allowance. */
export async function askPhoto(studentId: string, mediaType: string, base64: string, lang: Lang): Promise<PhotoView> {
  if (!(PHOTO_TYPES as readonly string[]).includes(mediaType) || !/^[A-Za-z0-9+/]+={0,2}$/.test(base64) || base64.length * 0.75 > PHOTO_MAX_BYTES) {
    return { status: "invalid" };
  }
  if (!llmConfigured()) return { status: "off" };
  const quota = await takeQuota(studentId, "tutor");
  if (!quota.ok) return { status: quota.status };
  const db = getSupabaseAdminServer();
  try {
    const outcome = await solvePhoto({ mediaType: mediaType as (typeof PHOTO_TYPES)[number], data: base64 }, lang, {
      // LLM_PHOTO_MODEL: an optional stronger model for reading figures and solving (default LLM_MODEL)
      // when the photo model is busy (e.g. 503 "high demand"), the same call goes to the main model
      llm: budgetedLLM("photo", db, process.env.LLM_PHOTO_MODEL ? withFallback(withModel(getLLM(), process.env.LLM_PHOTO_MODEL), getLLM(), `photo:${process.env.LLM_PHOTO_MODEL}`) : getLLM()),
      findCandidates: (terms) => findBankCandidates(db, terms),
      tutor: {
        llm: fastLLM("photo-tutor"),
        queryLlm: fastLLM("photo-query"),
        retrieveDepth: depthSearch(db),
        retrieve: async (keyword, meaning) => {
          const hits = await searchPassages(db, keyword, { meaningQuery: meaning, limit: 8 });
          return hits.map((h) => ({ id: h.id, chapterId: h.chapterId, heading: h.heading, content: h.content }));
        },
      },
    });
    // why a photo got no answer, without the question text or anything about the student
    if (outcome.kind !== "numerical" && outcome.kind !== "theory" && outcome.kind !== "bank") console.info("photo doubt", outcome.kind, "reason" in outcome ? outcome.reason : "");
    if (outcome.kind === "unverified") return { status: "ok", outcome: { kind: "unverified", question: outcome.question } };
    after(() => notePhotoDoubt(studentId, outcome));
    if (outcome.kind !== "theory") return { status: "ok", outcome };
    const cited = outcome.result.outcome.kind === "answer" ? outcome.result.outcome.cited : [];
    const shown = cited.length ? outcome.result.sources.filter((x) => cited.includes(x.n)) : outcome.result.sources.slice(0, 3);
    return { status: "ok", outcome, sources: await withNames(shown, lang) };
  } catch (e) {
    if (e instanceof BudgetExceeded) return { status: "busy" };
    throw e;
  }
}

// ── 2. NCERT-grounded explanation of a question in the student's own attempt ───────────────────────────────────────

export interface ExplanationView {
  status: AiStatus | "none";
  id?: string;
  body?: string;
  sources?: ShownSource[];
}

interface StoredSource {
  n: number;
  chunkId: string;
  chapterId: string;
  heading: string | null;
  /** Beyond-NCERT (OpenStax) passage: its credit line and link are shown with it (rule 6) */
  credit?: string;
  url?: string;
}

/** NCERT passages given to the written-solutions explainer (more than the 3 a student's "Explain" uses). */
export const SOLUTION_NCERT_SOURCES = 6;

/**
 * Evidence for a written worked solution (solutions job): the NCERT passages already linked to the question, then a
 * keyword + meaning search of NCERT on the question AND its options (same chapter first, then all of NCERT), up to
 * SOLUTION_NCERT_SOURCES; then up to 3 Beyond-NCERT passages (OpenStax, allowed by rule 6, credited). The explainer
 * prefers NCERT and the separate second check judges the explanation against exactly these passages.
 */
export async function solutionSources(questionId: string, stem: string, optionsText: string, chapterId: string | null): Promise<Source[]> {
  const db = getSupabaseAdminServer();
  const linked = await sourcesForQuestion(questionId, stem);
  const query = `${stem} ${optionsText}`.replace(/\s+/g, " ").trim();
  const [inChapter, everywhere] = await Promise.all([
    chapterId ? searchPassages(db, query, { chapter: chapterId, limit: 4, meaningQuery: stem }) : Promise.resolve([]),
    searchPassages(db, query, { limit: 6, meaningQuery: stem }),
  ]);
  const rows = [
    ...linked.map((s) => ({ chunkId: s.chunkId, chapterId: s.chapterId, heading: s.heading, text: s.text })),
    ...[...inChapter, ...everywhere].map((p) => ({ chunkId: p.id, chapterId: p.chapterId, heading: p.heading, text: p.content })),
  ];
  const ncert = numberSources(rows, SOLUTION_NCERT_SOURCES);
  const depth = await depthSearch(db)(query);
  return addDepthSources(ncert, depth);
}

export async function sourcesForQuestion(questionId: string, stem: string): Promise<Source[]> {
  const db = getSupabaseAdminServer();
  const { data: links } = await db
    .from("question_lines")
    .select("score, ncert_lines(chunk_id)")
    .eq("question_id", questionId)
    .order("score", { ascending: false })
    .limit(12);
  const chunkIds = [
    ...new Set(
      (links ?? [])
        .map((l) => (l.ncert_lines as unknown as { chunk_id: string } | null)?.chunk_id)
        .filter((c): c is string => Boolean(c)),
    ),
  ].slice(0, EXPLAIN_SOURCES);
  let rows: { id: string; chapter_id: string; heading: string | null; content: string }[] = [];
  if (chunkIds.length > 0) {
    const { data } = await db.from("ncert_chunks").select("id, chapter_id, heading, content").in("id", chunkIds);
    const byId = new Map((data ?? []).map((c) => [c.id as string, c]));
    rows = chunkIds.map((id) => byId.get(id)).filter((c): c is NonNullable<typeof c> => Boolean(c)) as typeof rows;
  } else {
    rows = (await searchPassages(db, stem, { limit: EXPLAIN_SOURCES })).map((p) => ({
      id: p.id,
      chapter_id: p.chapterId,
      heading: p.heading,
      content: p.content,
    }));
  }
  return numberSources(
    rows.map((c) => ({ chunkId: c.id, chapterId: c.chapter_id, heading: c.heading, text: c.content })),
    EXPLAIN_SOURCES,
  );
}

async function sourcesWithText(stored: StoredSource[], lang: Lang): Promise<ShownSource[]> {
  const ids = stored.filter((s) => !s.credit).map((s) => s.chunkId);
  const depthIds = stored.filter((s) => s.credit).map((s) => s.chunkId);
  const db = getSupabaseAdminServer();
  const [{ data }, { data: depth }] = await Promise.all([
    ids.length ? db.from("ncert_chunks").select("id, content").in("id", ids) : Promise.resolve({ data: [] }),
    depthIds.length ? db.from("depth_passages").select("id, content").in("id", depthIds) : Promise.resolve({ data: [] }),
  ]);
  const text = new Map([...(data ?? []), ...(depth ?? [])].map((c) => [c.id as string, c.content as string]));
  return withNames(stored.map((s) => ({ ...s, text: text.get(s.chunkId) ?? "" })), lang);
}

export async function explainForStudent(studentId: string, attemptId: string, questionId: string, lang: Lang): Promise<ExplanationView> {
  const db = getSupabaseAdminServer();
  // the question must be in a submitted attempt of this student
  const { data: attempt } = await db
    .from("attempts")
    .select("id, test_id, submitted_at")
    .eq("id", attemptId)
    .eq("student_id", studentId)
    .maybeSingle();
  if (!attempt?.submitted_at) return { status: "invalid" };
  const { data: inTest } = await db
    .from("test_questions")
    .select("question_id")
    .eq("test_id", attempt.test_id)
    .eq("question_id", questionId)
    .maybeSingle();
  if (!inTest) return { status: "invalid" };
  const { data: q } = await db
    .from("questions")
    .select("id, stem_en, answer, key_status, status, question_options(label, text_en)")
    .eq("id", questionId)
    .maybeSingle();
  if (!q || !q.answer || q.key_status === "disputed" || !/^[A-D]$/.test(String(q.answer))) return { status: "none" };

  const { data: cached } = await db
    .from("question_explanations")
    .select("id, answer, body, sources, withdrawn_at")
    .eq("question_id", questionId)
    .eq("lang", lang)
    .maybeSingle();
  if (cached && !cached.withdrawn_at && cached.answer === q.answer) {
    return { status: "ok", id: cached.id as string, body: cached.body as string, sources: await sourcesWithText(cached.sources as StoredSource[], lang) };
  }
  if (cached?.withdrawn_at) return { status: "none" }; // reported twice: not regenerated automatically
  if (!llmConfigured()) return { status: "off" };

  const sources = await sourcesForQuestion(questionId, String(q.stem_en ?? ""));
  if (sources.length === 0) return { status: "none" };
  const quota = await takeQuota(studentId, "explain");
  if (!quota.ok) return { status: quota.status };
  const options = Object.fromEntries(
    ((q.question_options ?? []) as { label: string; text_en: string | null }[]).map((o) => [o.label, o.text_en ?? ""]),
  );
  try {
    const r = await explainQuestion({ stem: String(q.stem_en ?? ""), options, answer: String(q.answer) }, sources, lang, {
      llm: budgetedLLM("explain", db),
      checker: fastLLM("explain-check"),
    });
    if (r.outcome.kind !== "answer" || !r.checked) return { status: "none" };
    const cited = new Set(r.outcome.cited);
    const stored: StoredSource[] = sources
      .filter((s) => cited.has(s.n))
      .map((s) => ({ n: s.n, chunkId: s.chunkId, chapterId: s.chapterId, heading: s.heading }));
    const { data: saved } = await db
      .from("question_explanations")
      .upsert(
        {
          question_id: questionId,
          lang,
          answer: q.answer,
          body: r.outcome.text,
          sources: stored,
          model: r.model ?? null,
          checked_by: fastModel() || process.env.LLM_MODEL || null,
          reports: 0,
          withdrawn_at: null,
        },
        { onConflict: "question_id,lang" },
      )
      .select("id")
      .single();
    return { status: "ok", id: saved?.id as string | undefined, body: r.outcome.text, sources: await withNames(sources.filter((s) => cited.has(s.n)), lang) };
  } catch (e) {
    if (e instanceof BudgetExceeded) return { status: "busy" };
    throw e;
  }
}

export async function reportExplanation(studentId: string, explanationId: string, note: string): Promise<boolean> {
  const { error } = await getSupabaseAdminServer().rpc("report_explanation", {
    p_explanation: explanationId,
    p_student: studentId,
    p_note: note.slice(0, 300),
  });
  return !error;
}

// ── 4. Conversational study agent ─────────────────────────────────────────────────────────────────────────────────

export interface PlanView {
  status: AiStatus;
  plan?: StudyPlan;
  chapterNames?: string[];
}

export async function planForStudent(studentId: string, raw: string, lang: Lang): Promise<PlanView> {
  const request = raw.replace(/\s+/g, " ").trim();
  if (request.length < 4 || request.length > 400) return { status: "invalid" };
  if (!llmConfigured()) return { status: "off" };
  const quota = await takeQuota(studentId, "agent");
  if (!quota.ok) return { status: quota.status };
  const chapters = (await getBuilderChapters(lang)).filter((c) => c.available > 0);
  try {
    const plan = await planStudy(
      request,
      chapters.map((c) => ({ id: c.id, name: c.name, subject: c.subject })),
      lang,
      { llm: fastLLM("agent"), sizes: CHAPTER_TEST_SIZES, minutesPerQuestion: MINUTES_PER_QUESTION },
    );
    const name = new Map(chapters.map((c) => [c.id, c.name]));
    return { status: "ok", plan, chapterNames: plan.chapterIds.map((id) => name.get(id) ?? id) };
  } catch (e) {
    if (e instanceof BudgetExceeded) return { status: "busy" };
    throw e;
  }
}

// ── 5. Study coach (tools: weak topics, revision, exam info, build a test, check arithmetic) ──────────────────────

export interface CoachView {
  status: AiStatus;
  answer?: string;
  /** Tests the coach built in this run; the student starts them from the app. */
  testIds?: string[];
}

export async function askCoach(studentId: string, raw: string, lang: Lang, stage: StudyStage, targetYear: number | null): Promise<CoachView> {
  const task = raw.replace(/\s+/g, " ").trim();
  if (task.length < 4 || task.length > 400) return { status: "invalid" };
  if (!llmConfigured()) return { status: "off" };
  const quota = await takeQuota(studentId, "agent");
  if (!quota.ok) return { status: quota.status };
  try {
    const r = await runStudyCoach({ studentId, task, lang, stage, targetYear });
    if (!r) return { status: "off" };
    if (r.run.stop === "done" && r.run.answer) return { status: "ok", answer: r.run.answer, testIds: r.testIds };
    return { status: r.testIds.length ? "ok" : "busy", answer: r.run.answer || undefined, testIds: r.testIds };
  } catch (e) {
    if (e instanceof BudgetExceeded) return { status: "busy" };
    throw e;
  }
}
