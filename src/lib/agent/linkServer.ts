import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { getSupabaseAdminServer } from "@/lib/supabaseServer";
import { getLLM, llmConfigured } from "@/lib/llm";
import { budgetedLLM, callsToday } from "@/lib/llmBudget";
import { fastLLM } from "@/lib/rag/server";
import { flag } from "@/lib/ops";
import { pageAll } from "@/lib/db/pageAll";
import { linkCheckRequest, linkRequest, parseLinkCheck, parseLinks, shortlist, type LinkLine, type LinkQuestion } from "@/lib/agents/lineLinker";

/**
 * NCERT links for approved past questions the word linker left unlinked (lineLinker.ts). Questions of chapters removed
 * from the syllabus are skipped (they have no NCERT lines). A question without a chapter gets the chapter of its
 * linked line. Each question is tried once (a "none" or rejected result is remembered in question_link_tries).
 * Its own daily allowance LINK_NIGHT_CALLS.
 */
const BATCH = 6;
/** Tries before this time were made with a smaller shortlist (10 lines, own chapter only): tried once more. */
const RETRY_BEFORE = "2026-11-07T17:15:00Z";
const allowance = () => {
  const n = Number(process.env.LINK_NIGHT_CALLS);
  return Number.isFinite(n) && n >= 0 ? n : 60;
};
const GROUP: Record<string, string> = { botany: "bio", zoology: "bio", physics: "phy", chemistry: "che" };

type QRow = { id: string; subject_id: string; chapter_id: string | null; stem_en: string | null; answer: string | null; question_options: { label: string; text_en: string | null }[]; chapters: { in_current_syllabus: boolean | null } | null };

async function todo(db: SupabaseClient, n: number): Promise<QRow[]> {
  const rows = await pageAll<QRow>((f, t) =>
    db.from("questions").select("id, subject_id, chapter_id, stem_en, answer, question_options(label, text_en), chapters(in_current_syllabus)").eq("status", "approved").eq("source", "pyq").eq("has_diagram", false).order("id").range(f, t),
  );
  const linked = new Set((await pageAll<{ question_id: string }>((f, t) => db.from("question_lines").select("question_id").order("question_id").range(f, t))).map((r) => r.question_id));
  const tried = new Set((await pageAll<{ question_id: string }>((f, t) => db.from("question_link_tries").select("question_id").gte("at", RETRY_BEFORE).order("question_id").range(f, t))).map((r) => r.question_id));
  return rows.filter((r) => !linked.has(r.id) && !tried.has(r.id) && r.stem_en && r.chapters?.in_current_syllabus !== false).slice(0, n);
}

const textOf = (r: QRow) => {
  const right = (r.answer ?? "").split(/[,|]/).map((a) => a.trim());
  const opts = r.question_options.filter((o) => right.includes(o.label)).map((o) => o.text_en ?? "");
  return `${r.stem_en}\nCorrect answer: ${opts.join(" / ") || "(see key)"}`;
};

export async function runLinksAtNight(db: SupabaseClient = getSupabaseAdminServer(), perRun = 10): Promise<{ linked: number; none: number; calls: number; stopped: string }> {
  const run = { linked: 0, none: 0, calls: 0, stopped: "" };
  const left = Math.min(perRun, allowance() - (await callsToday(db, ["links", "links-check"])));
  if (left < 2) return { ...run, stopped: "allowance used" };
  if (!llmConfigured() || (await flag("ai_saver", db)).on) return { ...run, stopped: "AI off or saver on" };
  const qs = await todo(db, Math.floor(left / 2) * BATCH);
  if (!qs.length) return { ...run, stopped: "all linked" };
  // NCERT lines of the subjects involved (Biology lines serve Botany and Zoology)
  const pools = new Map<string, LinkLine[]>();
  for (const g of new Set(qs.map((q) => GROUP[q.subject_id]).filter(Boolean))) {
    const lines = await pageAll<{ id: string; chapter_id: string; text: string }>((f, t) => db.from("ncert_lines").select("id, chapter_id, text").like("chapter_id", `${g}%`).order("id").range(f, t));
    pools.set(g, lines.map((l) => ({ id: l.id, chapterId: l.chapter_id, text: l.text })));
  }
  const writer = budgetedLLM("links", db, getLLM());
  const checker = fastLLM("links-check");
  for (let i = 0; i < qs.length; i += BATCH) {
    if (run.calls + 2 > left) {
      run.stopped = "allowance used";
      break;
    }
    const batch = qs.slice(i, i + BATCH).map((r) => {
      const q: LinkQuestion = { id: r.id, text: textOf(r), chapterId: r.chapter_id };
      const pool = pools.get(GROUP[r.subject_id]) ?? [];
      // a question with a chapter is matched inside that chapter first; without one, against the whole subject
      // 12 from its own chapter and 8 from the whole subject (chapter tags can name a neighbouring chapter)
      const own = r.chapter_id ? shortlist(q, pool.filter((l) => l.chapterId === r.chapter_id), 12) : [];
      const wide = shortlist(q, pool, 20).filter((l) => !own.includes(l)).slice(0, 20 - own.length);
      return { q, cands: [...own, ...wide] };
    });
    try {
      run.calls++;
      const picks = parseLinks((await writer.complete(linkRequest(batch))).text, batch);
      const chosen = batch.map((b) => ({ q: b.q, lines: picks.get(b.q.id) ?? [] })).filter((x) => x.lines.length);
      let ok = new Set<string>();
      if (chosen.length) {
        run.calls++;
        ok = parseLinkCheck((await checker.complete(linkCheckRequest(chosen))).text);
      }
      for (const b of batch) {
        const lines = chosen.find((c) => c.q.id === b.q.id)?.lines ?? [];
        const good = lines.length > 0 && ok.has(b.q.id);
        if (good) {
          await db.from("question_lines").upsert(lines.map((l) => ({ question_id: b.q.id, line_id: l.id, score: null, linked_by: "ai" })), { onConflict: "question_id,line_id", ignoreDuplicates: true });
          if (!b.q.chapterId) await db.from("questions").update({ chapter_id: lines[0].chapterId }).eq("id", b.q.id).is("chapter_id", null);
          run.linked++;
        } else run.none++;
        await db.from("question_link_tries").upsert({ question_id: b.q.id, result: good ? "linked" : lines.length ? "rejected" : "none", at: new Date().toISOString() }, { onConflict: "question_id" });
      }
    } catch (e) {
      run.stopped = (e as Error).message.slice(0, 120);
      break;
    }
  }
  return run;
}
