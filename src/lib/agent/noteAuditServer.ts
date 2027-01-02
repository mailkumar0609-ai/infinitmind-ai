import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { JEE_NOTES } from "@/content/jee";
import { readItems } from "@/lib/agents/batchSolver";
import { sourceHash } from "@/lib/agents/translator";
import { TRANSIENT } from "@/lib/agents/solutions";
import { freePictureLLM } from "@/lib/llm";
import { BudgetExceeded, budgetedLLM, callsToday } from "@/lib/llmBudget";
import { getSupabaseAdminServer } from "@/lib/supabaseServer";
import { modelOrder } from "./freeSolutionsServer";

/** A strong free model reads each JEE chapter note once and lists what it thinks is wrong. Nothing is changed by itself: a person decides (agent_events, agent = note-audit). */
const CALLS_A_DAY = 24;
const SYSTEM = `You are a strict senior teacher for JEE Advanced. Read one chapter note written for students and list every real mistake: wrong fact, wrong formula, missing condition that makes a statement false, sign or unit error, wrong step in a solution. Recalculate each worked answer.
Do not list style, missing topics or things that are merely short. If you are not sure that something is wrong, leave it out.
Reply with a JSON list only: [{"where":"the exact words","wrong":"what is wrong","right":"the correct statement"}]. Reply [{"where":"","wrong":"","right":""}] when there is no mistake.`;

export async function runNoteAudit(has: { gemini: boolean; openRouter: boolean }, db: SupabaseClient = getSupabaseAdminServer(), turn = Math.floor(Date.now() / 600_000)) {
  if (!has.gemini) return { stopped: "free Gemini not available" };
  if ((await callsToday(db, ["note-audit"])) >= CALLS_A_DAY) return { stopped: "today's share is used" };
  const { data } = await db.from("agent_events").select("detail").eq("agent", "note-audit").limit(1000);
  const done = new Set((data ?? []).map((e) => (e.detail as { hash?: string } | null)?.hash));
  const note = JEE_NOTES.find((n) => !done.has(sourceHash(JSON.stringify(n))));
  if (!note) return { stopped: "every note has been read" };
  try {
    const order = modelOrder("jee", "check", { gemini: true, openRouter: false }, undefined, turn + 2).slice(0, 2);
    const reply = await budgetedLLM("note-audit", db, freePictureLLM(order)).complete({ system: SYSTEM, messages: [{ role: "user", content: JSON.stringify(note) }], json: true, maxTokens: 3000, timeoutMs: 110_000 });
    const items = readItems(reply.text);
    if (!items.length && !/^\s*(```(json)?)?\s*\[\s*\]/.test(reply.text)) return { stopped: "the reply could not be read; continues next run" };
    const found = items.filter((i) => String(i.wrong ?? "").trim());
    await db.from("agent_events").insert({ student_id: null, agent: "note-audit", action: found.length ? "found" : "clean", detail: { chapter: note.chapterId, hash: sourceHash(JSON.stringify(note)), model: reply.model, found: found.slice(0, 12) } });
    return { chapter: note.chapterId, found: found.length, stopped: "" };
  } catch (e) {
    const why = (e as Error).message;
    if (!(e instanceof BudgetExceeded) && !TRANSIENT.test(why) && !why.startsWith("LLM request failed")) throw e;
    return { stopped: `AI service busy; continues next run (${why.slice(0, 160)})` };
  }
}
