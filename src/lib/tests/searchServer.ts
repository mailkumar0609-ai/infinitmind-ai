import "server-only";
import jeeAdvanced from "../../../data/processed/jee_advanced_questions.json";
import jeeMain from "../../../data/processed/jee_main_questions.json";
import jeeText from "../../../data/processed/jee_question_text.json";
import { levelOf, type Level } from "@/lib/agents/difficulty";
import { findQuestions, searchWords } from "@/lib/jee/search";
import { getSupabaseServer } from "@/lib/supabaseServer";
import type { ExamId, JeeGoal } from "@/config/neetPattern";

const CHAPTER_OF = new Map([...jeeMain, ...jeeAdvanced].map((x) => [`${x.p}_q${x.n}`, x.c as string | null]));
export const SEARCH_LIMIT = 20;
export interface Found { id: string; exam: string; stem: string | null; picture: string | null; whole: boolean; level: Level | null }

/** Official questions that hold all the words, newest first. No answers: the student tries them in a test. RLS: approved questions only. */
export async function searchQuestions(q: string, exam: ExamId, goal: JeeGoal, hindi: boolean): Promise<{ found: Found[]; total: number }> {
  const db = await getSupabaseServer();
  const columns = "id, exam, stem_en, stem_hi, diagram_path, picture_only, difficulty";
  const words = searchWords(q);
  if (!words.length) return { found: [], total: 0 };
  let rows: Record<string, unknown>[] = [];
  let total = 0;
  if (exam === "neet") {
    let query = db.from("questions").select(columns, { count: "exact" }).eq("exam", "neet").eq("status", "approved").not("paper_id", "is", null);
    const column = /[ऀ-ॿ]/.test(q) ? "stem_hi" : "stem_en";
    for (const w of words) query = query.ilike(column, `%${w.replace(/[%_\\]/g, "")}%`);
    const { data, count } = await query.order("id", { ascending: false }).limit(SEARCH_LIMIT);
    rows = data ?? [];
    total = count ?? rows.length;
  } else {
    // the chapter's name counts too: "electrostatics" is seldom printed in the question itself
    const { data: chapters } = await db.from("chapters").select("id, name_en");
    const name = new Map((chapters ?? []).map((c) => [c.id as string, c.name_en as string]));
    const all = Object.entries(jeeText as Record<string, string>).map(([id, text]) => ({ id, text: `${text} ${name.get(CHAPTER_OF.get(id) ?? "") ?? ""}` }));
    const advanced = (id: string) => /JEE-Advanced|IIT-JEE/.test(id);
    const r = findQuestions(all.filter((x) => goal === "advanced" || !advanced(x.id)), q, SEARCH_LIMIT);
    total = r.total;
    const { data } = await db.from("questions").select(columns).in("id", r.hits.map((h) => h.id)).eq("status", "approved");
    const place = new Map(r.hits.map((h, n) => [h.id, n]));
    rows = [...(data ?? [])].sort((a, b) => place.get(String(a.id))! - place.get(String(b.id))!);
  }
  return {
    total,
    found: rows.map((r) => ({
      id: r.id as string,
      exam: r.exam as string,
      stem: r.picture_only ? null : (((hindi && r.stem_hi) || r.stem_en) as string | null),
      picture: r.diagram_path ? `/${(r.diagram_path as string).replace(/^\/+/, "")}` : null,
      whole: !!r.picture_only,
      level: levelOf(r.difficulty as number | null),
    })),
  };
}
