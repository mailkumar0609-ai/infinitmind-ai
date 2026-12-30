import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { getSupabaseAdminServer } from "@/lib/supabaseServer";
import { getLLM, llmConfigured } from "@/lib/llm";
import { budgetedLLM, BudgetExceeded, monthlyBudget, nightCallsLeft, usageThisMonth } from "@/lib/llmBudget";
import { siteUrl } from "@/lib/publicTopics";
import { gateDiagram, labelExplanation, type DiagramQ, type RealExample } from "@/lib/agents/diagramGate";
import generated from "@/data/ncertDiagramQuestions.json";
import { TRANSIENT } from "@/lib/agents/solutions";
import { fastLLM } from "@/lib/rag/server";

/**
 * Original diagram questions from NCERT figures (scripts/ncert/diagram_questions.py, loaded as drafts) go live here,
 * at night with the worked solutions (pg_cron → /api/agent/diagrams): each one passes the image gate
 * (src/lib/agents/diagramGate.ts) or stays a draft with the reason (never retried). Same AI budget rule as the
 * solutions job: at most half the month's budget, students first; a busy AI service ends the run, not the question.
 */
const BUDGET_SHARE = 0.5;
const MAX_PER_RUN = 25;
const DEADLINE_MS = 240_000;
const LABELS = ["A", "B", "C", "D"] as const;

type Opt = { question_id: string; label: string; text_en: string };

type NewQ = { id: string; chapter_id: string; stem_en: string; stem_hi: string; options: Record<string, string>; answer: string; labels: Record<string, string>; diagram_path: string; ncert_ref: string; caption: string };

/** Adds questions from the generator's file that are not in the bank yet, as drafts (current-syllabus chapters only). */
export async function loadNewDiagramQuestions(db: SupabaseClient, rows: NewQ[] = generated as NewQ[]): Promise<number> {
  if (!rows.length) return 0;
  const { data: have } = await db.from("questions").select("id").in("id", rows.map((r) => r.id));
  const known = new Set((have ?? []).map((r) => r.id as string));
  const fresh = rows.filter((r) => !known.has(r.id));
  if (!fresh.length) return 0;
  const { data: ch } = await db.from("chapters").select("id, subject_id").in("id", [...new Set(fresh.map((r) => r.chapter_id))]).eq("in_current_syllabus", true);
  const subject = new Map((ch ?? []).map((c) => [c.id as string, c.subject_id as string]));
  const add = fresh.filter((r) => subject.has(r.chapter_id));
  if (!add.length) return 0;
  const { error } = await db.from("questions").insert(
    add.map((r) => ({
      id: r.id,
      source: "generated",
      subject_id: subject.get(r.chapter_id),
      chapter_id: r.chapter_id,
      stem_en: r.stem_en,
      stem_hi: r.stem_hi,
      style: "diagram",
      answer: r.answer,
      answer_source: "NCERT figure labels (read from the NCERT PDF)",
      explanation_en: labelExplanation(r),
      ncert_ref: r.ncert_ref,
      has_diagram: true,
      diagram_path: r.diagram_path,
      status: "draft",
    })),
  );
  if (error) throw new Error(`could not add diagram questions: ${error.message}`);
  await db.from("question_options").insert(add.flatMap((r) => Object.entries(r.options).map(([label, text_en]) => ({ question_id: r.id, label, text_en }))));
  return add.length;
}

export async function runDiagramGate(db: SupabaseClient = getSupabaseAdminServer(), started = Date.now()) {
  const out = { added: 0, approved: 0, kept: 0, remaining: 0, stopped: "" };
  out.added = await loadNewDiagramQuestions(db);
  if (!llmConfigured()) return { ...out, stopped: "no AI model configured" };
  const used = await usageThisMonth(db);
  if (used.inputTokens + used.outputTokens > monthlyBudget() * BUDGET_SHARE) return { ...out, stopped: "half of this month's AI budget is used; students come first" };

  const { data: todo } = await db
    .from("questions")
    .select("id, stem_en, chapter_id, subject_id, answer, diagram_path, ncert_ref").eq("exam", "neet")
    .eq("source", "generated")
    .eq("style", "diagram")
    .eq("status", "draft")
    .is("review_reason", null)
    .order("id")
    .limit(500);
  const rows = (todo ?? []) as { id: string; stem_en: string; chapter_id: string; subject_id: string; answer: "A" | "B" | "C" | "D"; diagram_path: string; ncert_ref: string }[];
  out.remaining = rows.length;
  if (!rows.length) return out;

  // real NEET diagram questions (text) for the level comparison: same chapter first, then same subject
  const { data: real } = await db.from("questions").select("id, stem_en, chapter_id, subject_id").eq("exam", "neet").eq("source", "pyq").eq("status", "approved").eq("has_diagram", true).limit(500);
  const realRows = (real ?? []) as { id: string; stem_en: string; chapter_id: string | null; subject_id: string }[];
  const ids = [...realRows.map((r) => r.id), ...rows.map((r) => r.id)];
  const opts = new Map<string, Opt[]>();
  for (let i = 0; i < ids.length; i += 200) {
    const { data } = await db.from("question_options").select("question_id, label, text_en").in("question_id", ids.slice(i, i + 200));
    for (const o of (data ?? []) as Opt[]) opts.set(o.question_id, [...(opts.get(o.question_id) ?? []), o]);
  }
  const textOf = (id: string) => (opts.get(id) ?? []).sort((a, b) => a.label.localeCompare(b.label)).map((o) => o.text_en);
  const examplesFor = (q: (typeof rows)[number]): RealExample[] =>
    [...realRows.filter((r) => r.chapter_id === q.chapter_id), ...realRows.filter((r) => r.chapter_id !== q.chapter_id && r.subject_id === q.subject_id), ...realRows]
      .filter((r, i, a) => a.findIndex((x) => x.id === r.id) === i)
      .slice(0, 3)
      .map((r) => ({ stem: r.stem_en, options: textOf(r.id) }));

  const solver = budgetedLLM("diagram-gate", db, getLLM());
  const checker = fastLLM("diagram-check");
  for (const q of rows.slice(0, MAX_PER_RUN)) {
    if (Date.now() - started > DEADLINE_MS) break;
    if (!(await nightCallsLeft(db))) {
      out.stopped = "tonight's AI allowance is used (the rest of the day's quota is kept for students); continues tomorrow night";
      break;
    }
    try {
      const res = await fetch(`${siteUrl()}/${q.diagram_path.replace(/^\/+/, "")}`);
      if (!res.ok) {
        out.stopped = `figure not published yet (${res.status}); continues after the next deploy`;
        break;
      }
      const image = { mediaType: "image/webp" as const, data: Buffer.from(await res.arrayBuffer()).toString("base64") };
      const o = textOf(q.id);
      if (o.length !== 4) throw new Error("not 4 options");
      const dq: DiagramQ = { stem: q.stem_en, options: Object.fromEntries(LABELS.map((l, i) => [l, o[i]])) as DiagramQ["options"], key: q.answer, caption: q.ncert_ref, image };
      const r = await gateDiagram(dq, examplesFor(q), solver, checker);
      if (r.pass) {
        await db.from("questions").update({ status: "approved", auto_approved: true, needs_review: false, updated_at: new Date().toISOString() }).eq("id", q.id).eq("status", "draft");
        out.approved++;
      } else {
        await db.from("questions").update({ review_reason: `diagram gate: ${r.why}`.slice(0, 300), updated_at: new Date().toISOString() }).eq("id", q.id);
        out.kept++;
      }
      out.remaining--;
      await db.from("agent_events").insert({ student_id: null, agent: "diagrams", action: r.pass ? "approved" : "kept_draft", detail: { q: q.id, ...(r.pass ? {} : { why: r.why.slice(0, 200) }) } });
    } catch (e) {
      if (e instanceof BudgetExceeded) {
        out.stopped = "monthly AI budget reached";
        break;
      }
      if (TRANSIENT.test((e as Error).message)) {
        out.stopped = "AI service busy (rate limit); continues next run";
        break;
      }
      await db.from("questions").update({ review_reason: `diagram gate error: ${(e as Error).message}`.slice(0, 300) }).eq("id", q.id);
      out.kept++;
      out.remaining--;
    }
  }
  return out;
}
