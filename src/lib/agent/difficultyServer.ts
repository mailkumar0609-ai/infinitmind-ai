import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import jeeText from "../../../data/processed/jee_question_text.json";
import { rateDifficulty, type RateItem } from "@/lib/agents/difficulty";
import { TRANSIENT } from "@/lib/agents/solutions";
import { GEMINI_FREE_LIGHT, freePictureLLM } from "@/lib/llm";
import { BudgetExceeded, budgetedLLM, callsToday } from "@/lib/llmBudget";
import { getSupabaseAdminServer } from "@/lib/supabaseServer";

const BATCH = 40;
/** Of the light model's 500 requests a day; the rest is for explanations and Hindi. */
const CALLS_A_DAY = 90;

/** Rates the next questions without a difficulty (Gemini's free light model; official questions only). */
export async function runDifficulty(has: { gemini: boolean }, db: SupabaseClient = getSupabaseAdminServer()) {
  if (!has.gemini) return { rated: 0, stopped: "free Gemini not available" };
  if ((await callsToday(db, ["difficulty"])) >= CALLS_A_DAY) return { rated: 0, stopped: "today's share is used" };
  // a random start, so that questions the AI cannot judge do not block the line
  const { count } = await db.from("questions").select("id", { count: "exact", head: true }).eq("status", "approved").is("difficulty", null);
  const from = Math.floor(Math.random() * Math.max(1, (count ?? 0) - BATCH * 2));
  const { data } = await db.from("questions").select("id, exam, stem_en, picture_only, question_options(label, text_en)").eq("status", "approved").is("difficulty", null).order("id").range(from, from + BATCH * 3 - 1);
  const text = jeeText as Record<string, string>;
  const items: RateItem[] = (data ?? [])
    .map((q) => ({
      id: q.id as string,
      exam: q.exam as string,
      text: q.picture_only ? (text[q.id as string] ?? "") : [q.stem_en, ...((q.question_options ?? []) as { label: string; text_en: string | null }[]).sort((a, b) => a.label.localeCompare(b.label)).map((o) => `(${o.label}) ${o.text_en ?? ""}`)].join(" "),
    }))
    .filter((q) => q.text.length > 20)
    .sort(() => Math.random() - 0.5)
    .slice(0, BATCH);
  if (!items.length) return { rated: 0, stopped: "every question that can be read is rated" };
  try {
    const rated = await rateDifficulty(items, budgetedLLM("difficulty", db, freePictureLLM([GEMINI_FREE_LIGHT])));
    const byValue = new Map<number, string[]>();
    for (const [id, d] of rated) byValue.set(d, [...(byValue.get(d) ?? []), id]);
    for (const [difficulty, ids] of byValue) {
      const { error } = await db.from("questions").update({ difficulty, difficulty_source: "ai" }).in("id", ids).is("difficulty", null);
      if (error) throw new Error(`503 not saved: ${error.message}`);
    }
    return { rated: rated.size, remaining: (count ?? 0) - rated.size, stopped: "" };
  } catch (e) {
    const why = (e as Error).message;
    if (!(e instanceof BudgetExceeded) && !TRANSIENT.test(why) && !why.startsWith("LLM request failed")) throw e;
    return { rated: 0, stopped: `AI service busy; continues next run (${why.slice(0, 160)})` };
  }
}
