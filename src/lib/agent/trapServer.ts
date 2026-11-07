import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { getSupabaseAdminServer } from "@/lib/supabaseServer";
import { getLLM, llmConfigured } from "@/lib/llm";
import { budgetedLLM, callsToday } from "@/lib/llmBudget";
import { fastLLM } from "@/lib/rag/server";
import { flag } from "@/lib/ops";
import { pageAll } from "@/lib/db/pageAll";
import { chapterWeight } from "@/lib/course/server";
import { cleanLine } from "@/lib/ncertLineQuality";
import { CLUSTER_VERSION, acceptedGroups, checkClusters, clusterCheckRequest, clusterRequest, needsRebuild, type ChapterTrap, type Misconception } from "@/lib/agents/trapClusters";
import { TRAP_BATCH, checkTraps, parseTrapCheck, parseTraps, trapCheckRequest, trapRequest, type TaggedQuestion, type Trap, type TrapQuestion } from "@/lib/agents/trapTagger";

/**
 * Builds the NEET mistake map (trapTagger.ts) at night: the most-asked chapters first, newest papers first within a
 * chapter. Its own daily allowance (TRAP_NIGHT_CALLS) so the other night jobs keep theirs; a few calls per 10-minute run.
 * Skipped: diagram questions (the writer cannot see the figure), disputed keys, questions without a single A–D key.
 */
export const DEFAULT_TRAP_NIGHT_CALLS = 40;
const allowance = () => {
  const n = Number(process.env.TRAP_NIGHT_CALLS);
  return Number.isFinite(n) && n >= 0 ? n : DEFAULT_TRAP_NIGHT_CALLS;
};

type Row = { id: string; chapter_id: string | null; stem_en: string | null; answer: string | null; key_status: string | null; has_diagram: boolean | null; papers: { year: number } | null };

async function nextQuestions(db: SupabaseClient, n: number): Promise<TrapQuestion[]> {
  const done = new Set((await pageAll<{ question_id: string }>((f, t) => db.from("question_traps").select("question_id").order("question_id").range(f, t))).map((r) => r.question_id));
  const rows = await pageAll<Row>((f, t) =>
    db.from("questions").select("id, chapter_id, stem_en, answer, key_status, has_diagram, papers(year)").eq("status", "approved").order("id").range(f, t),
  );
  const todo = rows
    .filter((r) => !done.has(r.id) && r.stem_en && /^[A-D]$/.test(r.answer ?? "") && r.key_status !== "disputed" && !r.has_diagram)
    .sort((a, b) => chapterWeight(b.chapter_id ?? "") - chapterWeight(a.chapter_id ?? "") || (b.papers?.year ?? 0) - (a.papers?.year ?? 0))
    .slice(0, n);
  if (!todo.length) return [];
  const ids = todo.map((r) => r.id);
  const [{ data: opts }, { data: links }] = await Promise.all([
    db.from("question_options").select("question_id, label, text_en").in("question_id", ids),
    db.from("question_lines").select("question_id, score, ncert_lines(id, text)").in("question_id", ids).order("score", { ascending: false }),
  ]);
  return todo
    .map((r) => {
      const options = Object.fromEntries((opts ?? []).filter((o) => o.question_id === r.id && o.text_en).map((o) => [o.label as string, o.text_en as string]));
      const ncert = (links ?? [])
        .filter((l) => l.question_id === r.id)
        .map((l) => (l.ncert_lines as unknown as { id: string; text: string } | null))
        .filter((l): l is { id: string; text: string } => !!l)
        .slice(0, 3)
        .map((l) => cleanLine(l.text, l.id));
      return { id: r.id, stem: r.stem_en!, options, answer: r.answer!, ncert };
    })
    .filter((q) => Object.keys(q.options).length === 4);
}

export interface TrapRun {
  approved: number;
  failed: number;
  calls: number;
  stopped: string;
}

/** Tags these questions: writer, code checks, second AI; every result is saved (failed ones are not tried again). */
export async function tagQuestions(db: SupabaseClient, qs: TrapQuestion[], maxCalls: number): Promise<TrapRun> {
  const run: TrapRun = { approved: 0, failed: 0, calls: 0, stopped: "" };
  const writer = budgetedLLM("traps", db, getLLM());
  const checker = fastLLM("traps-check");
  for (let i = 0; i < qs.length; i += TRAP_BATCH) {
    if (run.calls + 2 > maxCalls) {
      run.stopped = "allowance used";
      break;
    }
    const batch = qs.slice(i, i + TRAP_BATCH);
    try {
      run.calls++;
      const raw = parseTraps((await writer.complete(trapRequest(batch))).text);
      const result = new Map<string, TaggedQuestion | { why: string }>(batch.map((q) => [q.id, checkTraps(q, raw.get(q.id))]));
      const passed = batch.filter((q) => !("why" in result.get(q.id)!));
      if (passed.length) {
        run.calls++;
        const verdict = parseTrapCheck(
          (await checker.complete(trapCheckRequest(passed.map((q) => ({ q, tagged: result.get(q.id) as TaggedQuestion }))))).text,
          passed.map((q) => q.id),
        );
        for (const [id, why] of verdict) if (why) result.set(id, { why: `checker: ${why}` });
      }
      const rows = batch.map((q) => {
        const r = result.get(q.id)!;
        const ok = !("why" in r);
        return {
          question_id: q.id,
          answer: q.answer,
          idea: ok ? r.idea : null,
          traps: ok ? r.traps : null,
          status: ok ? "approved" : "failed",
          why: ok ? null : r.why,
          model: process.env.LLM_MODEL ?? null,
        };
      });
      await db.from("question_traps").upsert(rows, { onConflict: "question_id" });
      for (const r of rows) {
        if (r.status === "approved") run.approved++;
        else run.failed++;
      }
    } catch (e) {
      // busy or out of quota: nothing saved for this batch, it is tried again on the next run
      run.stopped = (e as Error).message.slice(0, 120);
      break;
    }
  }
  return run;
}

/** Night: a few batches per 10-minute run (migration 0056), inside TRAP_NIGHT_CALLS. */
export async function runTrapsAtNight(db: SupabaseClient = getSupabaseAdminServer(), perRun = 8): Promise<TrapRun> {
  const left = Math.min(perRun, allowance() - (await callsToday(db, ["traps", "traps-check"])));
  if (left < 2) return { approved: 0, failed: 0, calls: 0, stopped: "night allowance used" };
  if (!llmConfigured() || (await flag("ai_saver", db)).on) return { approved: 0, failed: 0, calls: 0, stopped: "AI off or saver on" };
  const qs = await nextQuestions(db, Math.floor(left / 2) * TRAP_BATCH);
  const run = qs.length ? await tagQuestions(db, qs.slice(0, Math.floor((left - 2) / 2) * TRAP_BATCH || TRAP_BATCH), left - 2) : { approved: 0, failed: 0, calls: 0, stopped: "all tagged" };
  // then one chapter's top misunderstandings, when its traps grew enough (2 calls)
  if (!run.stopped || run.stopped === "all tagged" || run.stopped === "allowance used") {
    const c = await buildNextCluster(db).catch((e) => ({ chapter: null, groups: 0, why: (e as Error).message.slice(0, 120) }));
    if (c.chapter) return { ...run, calls: run.calls + 2, stopped: `${run.stopped}; clusters ${c.chapter}: ${c.groups}${c.why ? ` (${c.why})` : ""}` };
  }
  return run;
}

/** For the report: the idea and the trap of each wrong option, for these questions (approved only). */
export async function trapsFor(db: SupabaseClient, questionIds: string[]): Promise<Map<string, { idea: string; traps: Trap[] }>> {
  const out = new Map<string, { idea: string; traps: Trap[] }>();
  if (!questionIds.length) return out;
  const { data } = await db.from("question_traps").select("question_id, answer, idea, traps").eq("status", "approved").in("question_id", questionIds);
  for (const r of data ?? []) out.set(r.question_id as string, { idea: r.idea as string, traps: (r.traps as Trap[]) ?? [] });
  return out;
}

/**
 * A chapter's top misunderstandings (trapClusters.ts), rebuilt when its tagged traps grew by a quarter. One chapter per
 * call, the most-asked chapter first; 2 AI calls.
 */
export async function buildNextCluster(db: SupabaseClient = getSupabaseAdminServer()): Promise<{ chapter: string | null; groups: number; why?: string }> {
  const rows = await pageAll<{ question_id: string; traps: Trap[]; questions: { chapter_id: string | null } | null }>((f, t) =>
    db.from("question_traps").select("question_id, traps, questions(chapter_id)").eq("status", "approved").order("question_id").range(f, t),
  );
  const byChapter = new Map<string, ChapterTrap[]>();
  for (const r of rows) {
    const ch = r.questions?.chapter_id;
    if (!ch) continue;
    const list = byChapter.get(ch) ?? [];
    for (const tr of r.traps ?? []) list.push({ ref: `${r.question_id}:${tr.label}`, trap: tr.trap, kind: tr.kind });
    byChapter.set(ch, list);
  }
  const { data: built } = await db.from("chapter_traps").select("chapter_id, traps_count, version");
  const at = new Map((built ?? []).filter((b) => b.version === CLUSTER_VERSION).map((b) => [b.chapter_id as string, Number(b.traps_count)]));
  const next = [...byChapter.entries()].filter(([ch, list]) => needsRebuild(list.length, at.get(ch) ?? null)).sort((a, b) => chapterWeight(b[0]) - chapterWeight(a[0]))[0];
  if (!next) return { chapter: null, groups: 0 };
  const [chapterId, traps] = next;
  const { data: ch } = await db.from("chapters").select("name_en").eq("id", chapterId).maybeSingle();
  const name = (ch?.name_en as string) ?? chapterId;
  const writer = budgetedLLM("traps", db, getLLM());
  const checker = fastLLM("traps-check");
  const list = traps.slice(0, 300); // the most a single call reads well
  const first = checkClusters((await writer.complete(clusterRequest(name, list))).text, list);
  let groups: Misconception[] = [];
  let why: string | null = null;
  if ("why" in first) why = first.why;
  else {
    const ok = acceptedGroups((await checker.complete(clusterCheckRequest(name, first.groups, list))).text, first.groups.length);
    groups = first.groups.filter((_, i) => ok.has(i));
    if (groups.length < 3) why = "checker kept fewer than 3 groups";
  }
  await db.from("chapter_traps").upsert(
    { chapter_id: chapterId, version: CLUSTER_VERSION, status: why ? "failed" : "approved", groups: why ? null : groups, traps_count: traps.length, why, model: process.env.LLM_MODEL ?? null, built_at: new Date().toISOString() },
    { onConflict: "chapter_id" },
  );
  return { chapter: chapterId, groups: groups.length, why: why ?? undefined };
}

/** The approved top misunderstandings of a chapter (for the AI teacher, sheets and reports). */
export async function chapterMisconceptions(db: SupabaseClient, chapterId: string): Promise<Misconception[]> {
  const { data } = await db.from("chapter_traps").select("groups").eq("chapter_id", chapterId).eq("status", "approved").eq("version", CLUSTER_VERSION).maybeSingle();
  return (data?.groups as Misconception[] | null) ?? [];
}
