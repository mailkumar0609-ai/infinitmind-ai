import { trapTags } from "@/lib/questionTags";
import "server-only";
import { groupOf, type SubjectId } from "@/config/neetPattern";
import type { SupabaseClient } from "@supabase/supabase-js";
import { getSupabaseAdminServer } from "@/lib/supabaseServer";
import {
  generateQuestions,
  pickStyleExamples,
  PROMPT_VERSION,
  type DifficultyLevel,
  type GeneratorStyle,
  type StyleExample,
} from "@/lib/agents/generator";
import { activeModels, modelVersions } from "@/lib/models";
import { budgetedLLM } from "@/lib/llmBudget";
import { questionDecision, verifyQuestions, type Verdict } from "@/lib/agents/qualityGate";
import { checkLevel, numericProblem, STRICT_GATE_VERSION, strictDecision, type ExampleQuestion, type LevelVerdict } from "@/lib/agents/strictGate";
import type { OptionLabel } from "@/lib/types";

/**
 * Admin / cron side of the generator. Service role, called only after requireAdmin / currentAdmin or from the
 * protected content cron. Each draft goes through the quality gate (src/lib/agents/qualityGate.ts): if every
 * automatic check passes it is approved at once (auto_approved = true, founder decision 2026-10-22); otherwise it
 * stays a draft that students never see (RLS shows only approved questions) and can be reviewed by hand.
 */

const LABELS: OptionLabel[] = ["A", "B", "C", "D"];
const PAGE = 1000;

export interface SectionChoice {
  id: string;
  chapterId: string;
  chapterName: string;
  heading: string;
  passages: number;
  generated: number;
  /** Forecast probability for the next exam, when the section is in the forecast. */
  forecast: number | null;
}

async function pageAll<T>(q: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: unknown }>): Promise<T[]> {
  const out: T[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await q(from, from + PAGE - 1);
    if (error) throw new Error("database read failed");
    out.push(...(data ?? []));
    if (!data || data.length < PAGE) return out;
  }
}

export async function listSections(): Promise<SectionChoice[]> {
  const db = getSupabaseAdminServer();
  const models = await activeModels(db);
  const { section } = models;
  const [chunks, chapters, gens, forecasts] = await Promise.all([
    pageAll<{ id: string; section_id: string; chapter_id: string; heading: string }>((f, t) =>
      db.from("ncert_chunks").select("id, section_id, chapter_id, heading").order("id").range(f, t),
    ),
    db.from("chapters").select("id, name_en, ncert_class, ncert_chapter_no").order("ncert_class").order("ncert_chapter_no"),
    pageAll<{ chunk_id: string }>((f, t) => db.from("question_generation").select("chunk_id").order("question_id").range(f, t)),
    db.from("section_forecasts").select("section_id, probability, model_version").in("model_version", modelVersions(models, "section")).eq("target_year", section.targetYear).limit(5000),
  ]);
  const chapterOrder = new Map((chapters.data ?? []).map((c, i) => [c.id as string, i]));
  const chapterName = new Map((chapters.data ?? []).map((c) => [c.id as string, `${c.ncert_class}.${c.ncert_chapter_no} ${c.name_en}`]));
  const generated = new Map<string, number>();
  const sectionOfChunk = new Map(chunks.map((c) => [c.id, c.section_id]));
  for (const g of gens) {
    const s = sectionOfChunk.get(g.chunk_id);
    if (s) generated.set(s, (generated.get(s) ?? 0) + 1);
  }
  const forecast = new Map((forecasts.data ?? []).map((f) => [f.section_id as string, Number(f.probability)]));

  const sections = new Map<string, SectionChoice>();
  for (const c of chunks) {
    const s = sections.get(c.section_id);
    if (s) s.passages++;
    else
      sections.set(c.section_id, {
        id: c.section_id,
        chapterId: c.chapter_id,
        chapterName: chapterName.get(c.chapter_id) ?? c.chapter_id,
        heading: c.heading,
        passages: 1,
        generated: generated.get(c.section_id) ?? 0,
        forecast: forecast.has(c.section_id) ? forecast.get(c.section_id)! : null,
      });
  }
  return [...sections.values()].sort(
    (a, b) =>
      (chapterOrder.get(a.chapterId) ?? 0) - (chapterOrder.get(b.chapterId) ?? 0) ||
      a.heading.localeCompare(b.heading, undefined, { numeric: true }),
  );
}

/** The passage of a section that has the fewest generated questions so far (spreads questions over the text). */
async function nextPassage(db: SupabaseClient, sectionId: string) {
  const { data: chunks } = await db
    .from("ncert_chunks")
    .select("id, chapter_id, heading, content, seq, chapters(name_en, subject_id, ncert_class, ncert_chapter_no)")
    .eq("section_id", sectionId)
    .order("seq");
  if (!chunks || chunks.length === 0) return null;
  const { data: used } = await db.from("question_generation").select("chunk_id").in("chunk_id", chunks.map((c) => c.id));
  const n = new Map<string, number>();
  for (const u of used ?? []) n.set(u.chunk_id as string, (n.get(u.chunk_id as string) ?? 0) + 1);
  return [...chunks].sort((a, b) => (n.get(a.id) ?? 0) - (n.get(b.id) ?? 0) || a.seq - b.seq)[0] as unknown as {
    id: string;
    chapter_id: string;
    heading: string;
    content: string;
    chapters: { name_en: string; subject_id: string; ncert_class: number; ncert_chapter_no: number };
  };
}

export interface GenerateOutcome {
  created: number;
  /** Drafts that passed the quality gate and went live. */
  autoApproved: number;
  rejected: { stem: string; reason: string }[];
  error?: string;
}

export async function generateDrafts(
  adminId: string | null,
  sectionId: string,
  style: GeneratorStyle,
  difficulty: DifficultyLevel,
  count: number,
): Promise<GenerateOutcome> {
  const db = getSupabaseAdminServer();
  const p = await nextPassage(db, sectionId);
  if (!p) return { created: 0, autoApproved: 0, rejected: [], error: "No NCERT passages for this section. Run npm run db:load-ncert first." };

  const existing = await pageAll<{ stem_en: string }>((f, t) =>
    db.from("questions").select("stem_en").eq("exam", "neet").eq("chapter_id", p.chapter_id).neq("status", "rejected").order("id").range(f, t),
  );
  // Official NCERT Exemplar questions of this chapter, shown to the generator for style only.
  const { data: ex } = await db
    .from("questions")
    .select("id, stem_en, style, answer, question_options(label, text_en)").eq("exam", "neet")
    .eq("chapter_id", p.chapter_id)
    .eq("source", "exemplar")
    .eq("status", "approved")
    .limit(60);
  const pool: StyleExample[] = (ex ?? []).flatMap((q) => {
    const o = Object.fromEntries(((q.question_options ?? []) as { label: string; text_en: string }[]).map((x) => [x.label, x.text_en]));
    return o.A && o.B && o.C && o.D && q.answer
      ? [{ id: q.id as string, stem: q.stem_en as string, style: q.style as string, answer: q.answer as OptionLabel, options: o as Record<OptionLabel, string> }]
      : [];
  });
  const chapterName = `Class ${p.chapters.ncert_class}, Chapter ${p.chapters.ncert_chapter_no} (${p.chapters.name_en})`;

  let result;
  try {
    result = await generateQuestions({
      passage: { id: p.id, chapterName, heading: p.heading, content: p.content, subject: groupOf(p.chapters.subject_id as SubjectId) },
      style,
      difficulty,
      count,
      existingStems: existing.map((e) => e.stem_en),
      styleExamples: pickStyleExamples(pool, style, p.id),
      levelExamples: await realExamples(db, p.chapter_id).catch(() => []),
    }, budgetedLLM("generate", db));
  } catch (e) {
    return { created: 0, autoApproved: 0, rejected: [], error: `The model call failed: ${(e as Error).message.slice(0, 300)}` };
  }

  // Quality gate: a strict checker that sees the key (the blind solver already ran inside the generator).
  let verdicts: (Verdict | null)[] = result.drafts.map(() => null);
  try {
    const v = await verifyQuestions(p.content, result.drafts, budgetedLLM("check-question", db), groupOf(p.chapters.subject_id as SubjectId));
    verdicts = v.verdicts;
    result.inputTokens += v.inputTokens;
    result.outputTokens += v.outputTokens;
  } catch {
    // No verdict → the gate keeps the draft back.
  }

  // Strict bar (founder decision 2026-10-29): compare with 3 real past NEET questions on this chapter.
  let levels: (LevelVerdict | null)[] = result.drafts.map(() => null);
  try {
    const examples = await realExamples(db, p.chapter_id);
    const l = await checkLevel(result.drafts, examples, budgetedLLM("check-level", db));
    levels = l.verdicts;
    result.inputTokens += l.inputTokens;
    result.outputTokens += l.outputTokens;
  } catch {
    // No verdict → the strict gate keeps the draft back.
  }

  let created = 0;
  let autoApproved = 0;
  const perDraft = result.drafts.length || 1;
  for (const [i, d] of result.drafts.entries()) {
    const gate = strictDecision({
      base: questionDecision({ answer: d.answer, warnings: d.warnings, solverAnswer: d.solverAnswer, verdict: verdicts[i] }),
      numeric: numericProblem(d),
      level: levels[i],
      ncertLinked: Boolean(p.id),
    });
    const now = new Date().toISOString();
    const { data: q, error } = await db
      .from("questions")
      .insert({
        source: "generated",
        subject_id: p.chapters.subject_id,
        chapter_id: p.chapter_id,
        stem_en: d.stem,
        style: d.style,
        difficulty: d.difficulty,
        answer: d.answer,
        answer_source: gate.approve
          ? "Written from NCERT; key confirmed by a blind solver, a strict checker, a code recomputation (numericals) and a NEET-level comparison (automatic)"
          : "Written from NCERT by the generator; key not confirmed by the automatic checks",
        explanation_en: d.explanation,
        ncert_ref: `NCERT ${chapterName}, ${p.heading}`,
        status: gate.approve ? "approved" : "draft",
        needs_review: !gate.approve,
        auto_approved: gate.approve,
        review_reason: gate.approve ? null : gate.reasons.join("; ").slice(0, 500),
      })
      .select("id")
      .single();
    if (error || !q) {
      result.rejected.push({ stem: d.stem.slice(0, 200), reason: "could not be saved" });
      continue;
    }
    const traps = trapTags(d.stem);
    const writes = await Promise.all([
      db.from("question_options").insert(LABELS.map((l) => ({ question_id: q.id, label: l, text_en: d.options[l] }))),
      ...(traps.length ? [db.from("question_tags").insert(traps.map((tag) => ({ question_id: q.id, tag })))] : []),
      db.from("question_generation").insert({
        question_id: q.id,
        chunk_id: p.id,
        model: result.model,
        prompt_version: PROMPT_VERSION,
        evidence: d.evidence,
        checks: { warnings: d.warnings, solverAnswer: d.solverAnswer, verdict: verdicts[i], level: levels[i], calc: d.calc, gate: STRICT_GATE_VERSION, gateReasons: gate.reasons },
        ...(gate.approve ? { reviewed_at: now, review_decision: "approved", review_note: `automatic (${STRICT_GATE_VERSION})` } : {}),
        input_tokens: Math.round(result.inputTokens / perDraft),
        output_tokens: Math.round(result.outputTokens / perDraft),
        created_by: adminId,
      }),
      db.from("question_chunks").insert({ question_id: q.id, chunk_id: p.id, rank: 1, score: null, linked_by: "generator" }),
    ]);
    if (writes.some((w) => w.error)) {
      await db.from("questions").delete().eq("id", q.id).eq("source", "generated");
      result.rejected.push({ stem: d.stem.slice(0, 200), reason: "could not be saved" });
      continue;
    }
    created++;
    if (gate.approve) autoApproved++;
  }
  return { created, autoApproved, rejected: result.rejected };
}

export interface PendingDraft {
  questionId: string;
  stem: string;
  options: Record<OptionLabel, string>;
  answer: OptionLabel | null;
  explanation: string | null;
  style: string;
  ncertRef: string | null;
  evidence: string;
  passageHeading: string;
  passage: string;
  warnings: string[];
  solverAnswer: OptionLabel | null;
  model: string;
  createdAt: string;
}

export async function listPending(limit = 20): Promise<{ drafts: PendingDraft[]; pending: number; approved: number; rejected: number }> {
  const db = getSupabaseAdminServer();
  const [{ data }, pending, approved, rejected] = await Promise.all([
    db
      .from("question_generation")
      .select(
        "question_id, evidence, checks, model, created_at, ncert_chunks(heading, content), questions(stem_en, answer, explanation_en, style, ncert_ref, question_options(label, text_en))",
      )
      .is("reviewed_at", null)
      .order("created_at")
      .limit(limit),
    db.from("question_generation").select("question_id", { count: "exact", head: true }).is("reviewed_at", null),
    db.from("question_generation").select("question_id", { count: "exact", head: true }).eq("review_decision", "approved"),
    db.from("question_generation").select("question_id", { count: "exact", head: true }).eq("review_decision", "rejected"),
  ]);
  type Row = {
    question_id: string;
    evidence: string;
    checks: { warnings?: string[]; solverAnswer?: OptionLabel | null } | null;
    model: string;
    created_at: string;
    ncert_chunks: { heading: string; content: string } | null;
    questions: {
      stem_en: string;
      answer: string | null;
      explanation_en: string | null;
      style: string;
      ncert_ref: string | null;
      question_options: { label: OptionLabel; text_en: string }[];
    } | null;
  };
  const drafts = ((data ?? []) as unknown as Row[])
    .filter((r) => r.questions)
    .map((r) => {
      const q = r.questions!;
      const options = Object.fromEntries(LABELS.map((l) => [l, q.question_options.find((o) => o.label === l)?.text_en ?? ""])) as Record<
        OptionLabel,
        string
      >;
      return {
        questionId: r.question_id,
        stem: q.stem_en,
        options,
        answer: LABELS.includes(q.answer as OptionLabel) ? (q.answer as OptionLabel) : null,
        explanation: q.explanation_en,
        style: q.style,
        ncertRef: q.ncert_ref,
        evidence: r.evidence,
        passageHeading: r.ncert_chunks?.heading ?? "",
        passage: r.ncert_chunks?.content ?? "",
        warnings: r.checks?.warnings ?? [],
        solverAnswer: r.checks?.solverAnswer ?? null,
        model: r.model,
        createdAt: r.created_at,
      };
    });
  return { drafts, pending: pending.count ?? 0, approved: approved.count ?? 0, rejected: rejected.count ?? 0 };
}

export async function reviewDraft(
  adminId: string,
  questionId: string,
  decision: "approved" | "rejected",
  key: OptionLabel | null,
  note: string,
): Promise<boolean> {
  const db = getSupabaseAdminServer();
  const { data: g } = await db.from("question_generation").select("question_id, reviewed_at").eq("question_id", questionId).maybeSingle();
  if (!g || g.reviewed_at) return false;
  const update =
    decision === "approved"
      ? {
          status: "approved",
          needs_review: false,
          ...(key ? { answer: key } : {}),
          answer_source: "Written from NCERT; key checked by a reviewer",
        }
      : { status: "rejected", needs_review: false };
  const { error } = await db.from("questions").update(update).eq("id", questionId).eq("source", "generated").eq("status", "draft");
  if (error) return false;
  await db
    .from("question_generation")
    .update({ reviewed_by: adminId, reviewed_at: new Date().toISOString(), review_decision: decision, review_note: note.slice(0, 500) || null })
    .eq("question_id", questionId);
  return true;
}

/** Three real past NEET questions on a chapter for the NEET-level comparison: recent years first, live ones only. */
async function realExamples(db: SupabaseClient, chapterId: string): Promise<ExampleQuestion[]> {
  const { data } = await db
    .from("questions")
    .select("stem_en, papers(year), question_options(label, text_en)").eq("exam", "neet")
    .eq("source", "pyq")
    .eq("status", "approved")
    .eq("chapter_id", chapterId)
    .eq("has_diagram", false)
    .limit(60);
  const rows = (data ?? [])
    .map((q) => ({
      year: ((q.papers as unknown as { year: number } | null)?.year ?? null) as number | null,
      stem: String(q.stem_en ?? ""),
      options: Object.fromEntries(((q.question_options ?? []) as { label: string; text_en: string | null }[]).map((o) => [o.label, o.text_en ?? ""])),
    }))
    .filter((q) => q.stem.length > 20 && Object.keys(q.options).length === 4)
    .sort((a, b) => (b.year ?? 0) - (a.year ?? 0));
  return rows.slice(0, 3);
}
