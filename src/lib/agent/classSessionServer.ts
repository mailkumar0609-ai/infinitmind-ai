import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { getSupabaseAdminServer } from "@/lib/supabaseServer";
import { pageAll } from "@/lib/db/pageAll";
import { goalFor, planFocusFor } from "@/lib/agent/goal";
import { applyClassAnswers } from "@/lib/lines/server";
import { linesForQuestion, markClass, pickTodayClass, type ClassCandidate } from "@/lib/agents/classPlan";
import type { LessonContent } from "@/lib/agents/lesson";

/** The AI teacher's classes in the plan: today's class, a finished class saved, practice after class. */

/** Sections with a ready (approved, not withdrawn) class, with how often NEET asked their lines. */
async function readyClasses(db: SupabaseClient): Promise<ClassCandidate[]> {
  const { data } = await db.from("lessons").select("section_id, chapter_id, ncert_sections(section_no, title_en)").eq("status", "approved").eq("lang", "en").is("withdrawn_at", null).limit(2000);
  const rows = (data ?? []) as unknown as { section_id: string; chapter_id: string; ncert_sections: { section_no: string; title_en: string } | null }[];
  if (!rows.length) return [];
  const asked = new Map<string, number>();
  const ids = [...new Set(rows.map((r) => r.section_id))];
  for (let i = 0; i < ids.length; i += 100) {
    const lines = await pageAll<{ section_id: string; asked: number }>((f, t) => db.from("ncert_lines").select("section_id, asked").in("section_id", ids.slice(i, i + 100)).order("id").range(f, t));
    for (const l of lines) asked.set(l.section_id, (asked.get(l.section_id) ?? 0) + Number(l.asked));
  }
  return rows.map((r) => ({ sectionId: r.section_id, chapterId: r.chapter_id, title: `${r.ncert_sections?.section_no ?? ""} ${r.ncert_sections?.title_en ?? ""}`.trim(), asked: asked.get(r.section_id) ?? 0 }));
}

export interface TodayClass {
  sectionId: string;
  title: string;
  doneToday: boolean;
}

/** Today's class for this student (null when no class is ready yet). A class finished today stays shown as done. */
export async function todayClass(studentId: string, db: SupabaseClient = getSupabaseAdminServer()): Promise<TodayClass | null> {
  const cands = await readyClasses(db);
  if (!cands.length) return null;
  const { data: sessions } = await db.from("class_sessions").select("section_id, finished_at").eq("student_id", studentId).order("finished_at", { ascending: false }).limit(500);
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
  const doneToday = (sessions ?? []).find((s) => new Date(s.finished_at as string).toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" }) === today);
  if (doneToday) {
    const c = cands.find((x) => x.sectionId === doneToday.section_id);
    if (c) return { sectionId: c.sectionId, title: c.title, doneToday: true };
  }
  const goal = await goalFor(studentId, new Date(), db).catch(() => null);
  const plan = (await planFocusFor(studentId, goal, db).catch(() => null)) ?? { fix: [], learn: [] };
  const pick = pickTodayClass(cands, plan, new Set((sessions ?? []).map((s) => s.section_id as string)));
  return pick ? { sectionId: pick.sectionId, title: pick.title, doneToday: false } : null;
}

/** A finished class: marked here by code from the lesson's own keys, saved, and counted for the NCERT lines. */
export async function finishClass(studentId: string, sectionId: string, picked: (string | null)[], db: SupabaseClient = getSupabaseAdminServer()): Promise<{ correct: number; total: number } | null> {
  const { data: lesson } = await db.from("lessons").select("content").eq("section_id", sectionId).eq("lang", "en").eq("status", "approved").is("withdrawn_at", null).order("created_at", { ascending: false }).limit(1).maybeSingle();
  if (!lesson) return null;
  const check = (lesson.content as LessonContent).check;
  const mark = markClass(check.map((q) => q.answer), check.map((_, i) => picked[i] ?? null));
  const lines = await pageAll<{ id: string; text: string }>((f, t) => db.from("ncert_lines").select("id, text").eq("section_id", sectionId).in("tier", ["gold", "high", "core"]).order("id").range(f, t));
  const events = check.flatMap((q, i) => (picked[i] ? linesForQuestion(q, lines).map((lineId) => ({ lineId, correct: mark.right[i] })) : []));
  await applyClassAnswers(db, studentId, events);
  await db.from("class_sessions").insert({ student_id: studentId, section_id: sectionId, correct: mark.correct, total: mark.total });
  return { correct: mark.correct, total: mark.total };
}

/** After class: up to 5 approved real NEET questions on this section's lines, unseen first. */
export async function classPracticeIds(sectionId: string, studentId: string, db: SupabaseClient = getSupabaseAdminServer(), n = 5): Promise<string[]> {
  const lines = await pageAll<{ id: string; asked: number }>((f, t) => db.from("ncert_lines").select("id, asked").eq("section_id", sectionId).order("id").range(f, t));
  if (!lines.length) return [];
  const { data: links } = await db.from("question_lines").select("question_id, score, questions!inner(status)").in("line_id", lines.slice(0, 300).map((l) => l.id)).eq("questions.status", "approved").order("score", { ascending: false }).limit(200);
  const ranked = [...new Set((links ?? []).map((l) => l.question_id as string))];
  const { data: seenRows } = await db.from("attempts").select("result").eq("student_id", studentId).not("result", "is", null).order("submitted_at", { ascending: false }).limit(60);
  const seen = new Set((seenRows ?? []).flatMap((a) => ((a.result as { questions?: { questionId: string }[] } | null)?.questions ?? []).map((q) => q.questionId)));
  return [...ranked.filter((q) => !seen.has(q)), ...ranked.filter((q) => seen.has(q))].slice(0, n);
}
