import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { getSupabaseAdminServer } from "@/lib/supabaseServer";
import { pageAll } from "@/lib/db/pageAll";
import { goalFor, planFocusFor } from "@/lib/agent/goal";
import { applyClassAnswers } from "@/lib/lines/server";
import { buildSchedule, linesForQuestion, markClass, type ClassCandidate } from "@/lib/agents/classPlan";
import { SUBJECTS } from "@/config/neetPattern";
import { CLASSES_PER_DAY, SCHEDULE_DAYS } from "@/config/content";
import type { LessonContent } from "@/lib/agents/lesson";

/** The AI teacher's classes in the plan: today's class, a finished class saved, practice after class. */

/** Sections with a ready (approved, not withdrawn) class, with how often NEET asked their lines. */
async function readyClasses(db: SupabaseClient): Promise<ClassCandidate[]> {
  const { data } = await db.from("lessons").select("section_id, chapter_id, ncert_sections(section_no, title_en), chapters(subject_id, ncert_class, ncert_chapter_no, name_en, name_hi)").eq("status", "approved").eq("lang", "en").is("withdrawn_at", null).limit(2000);
  type Ch = { subject_id: string; ncert_class: number; ncert_chapter_no: number; name_en: string; name_hi: string | null };
  const rows = (data ?? []) as unknown as { section_id: string; chapter_id: string; ncert_sections: { section_no: string; title_en: string } | null; chapters: Ch | null }[];
  if (!rows.length) return [];
  const asked = new Map<string, number>();
  const ids = [...new Set(rows.map((r) => r.section_id))];
  for (let i = 0; i < ids.length; i += 100) {
    const lines = await pageAll<{ section_id: string; asked: number }>((f, t) => db.from("ncert_lines").select("section_id, asked").in("section_id", ids.slice(i, i + 100)).order("id").range(f, t));
    for (const l of lines) asked.set(l.section_id, (asked.get(l.section_id) ?? 0) + Number(l.asked));
  }
  return rows.map((r) => ({
    sectionId: r.section_id,
    chapterId: r.chapter_id,
    title: `${r.ncert_sections?.section_no ?? ""} ${r.ncert_sections?.title_en ?? ""}`.trim(),
    asked: asked.get(r.section_id) ?? 0,
    subject: r.chapters?.subject_id,
    sectionNo: r.ncert_sections?.section_no,
    chapterOrder: r.chapters ? r.chapters.ncert_class * 100 + r.chapters.ncert_chapter_no : undefined,
    chapterName: r.chapters?.name_en,
  }));
}

export interface TodayClass {
  sectionId: string;
  title: string;
  doneToday: boolean;
}

export interface ScheduledClass {
  sectionId: string;
  title: string;
  subject: string;
  chapterName: string;
  /** Score of the student's latest finish (null when not taken yet). */
  last: { correct: number; total: number; at: string } | null;
}

export interface ClassSchedule {
  today: (ScheduledClass & { doneToday: boolean })[];
  upcoming: ScheduledClass[][];
  /** The class "Start class" opens: the first of today's not finished yet, else the next in the queue. */
  next: ScheduledClass | null;
  finished: number;
  total: number;
  perDay: number;
}

const istDay = (d: string | Date) => new Date(d).toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });

/**
 * The student's class timetable (agents/classPlan.buildSchedule): today's classes, the next days, and which class
 * "Start class" opens. Null when no class is ready yet.
 */
export async function classSchedule(studentId: string, db: SupabaseClient = getSupabaseAdminServer()): Promise<ClassSchedule | null> {
  const cands = await readyClasses(db);
  if (!cands.length) return null;
  const { data: sessions } = await db.from("class_sessions").select("section_id, finished_at, correct, total").eq("student_id", studentId).order("finished_at", { ascending: false }).limit(1000);
  const rows = (sessions ?? []) as { section_id: string; finished_at: string; correct: number; total: number }[];
  const latest = new Map<string, { correct: number; total: number; at: string }>();
  for (const r of rows) if (!latest.has(r.section_id)) latest.set(r.section_id, { correct: r.correct, total: r.total, at: r.finished_at });
  const today = istDay(new Date());
  const doneToday = [...new Set(rows.filter((r) => istDay(r.finished_at) === today).reverse().map((r) => r.section_id))];
  const goal = await goalFor(studentId, new Date(), db).catch(() => null);
  const plan = (await planFocusFor(studentId, goal, db).catch(() => null)) ?? { fix: [], learn: [] };
  const s = buildSchedule(cands, plan, new Set(latest.keys()), doneToday, SUBJECTS, CLASSES_PER_DAY, SCHEDULE_DAYS);
  const view = (c: ClassCandidate): ScheduledClass => ({ sectionId: c.sectionId, title: c.title, subject: c.subject ?? "", chapterName: c.chapterName ?? "", last: latest.get(c.sectionId) ?? null });
  const todayList = s.today.map((c) => ({ ...view(c), doneToday: doneToday.includes(c.sectionId) }));
  const next = todayList.find((c) => !c.doneToday) ?? (s.queue[0] ? view(s.queue[0]) : null);
  return { today: todayList, upcoming: s.upcoming.map((d) => d.map(view)), next, finished: cands.filter((c) => latest.has(c.sectionId)).length, total: cands.length, perDay: CLASSES_PER_DAY };
}

/** Today's class for the Today page: the next class of today's schedule (or today's last one, done). */
export async function todayClass(studentId: string, db: SupabaseClient = getSupabaseAdminServer()): Promise<TodayClass | null> {
  const s = await classSchedule(studentId, db);
  if (!s) return null;
  const open = s.today.find((c) => !c.doneToday);
  if (open) return { sectionId: open.sectionId, title: open.title, doneToday: false };
  const last = s.today[s.today.length - 1];
  return last ? { sectionId: last.sectionId, title: last.title, doneToday: true } : null;
}

/** The class after this one in the student's timetable (for the end-of-class button). */
export async function nextScheduled(studentId: string, currentId: string, db: SupabaseClient = getSupabaseAdminServer()): Promise<{ id: string; title: string; today: boolean } | null> {
  const s = await classSchedule(studentId, db);
  if (!s) return null;
  const todayNext = s.today.find((c) => !c.doneToday && c.sectionId !== currentId);
  if (todayNext) return { id: todayNext.sectionId, title: todayNext.title, today: true };
  const later = s.upcoming.flat().find((c) => c.sectionId !== currentId);
  return later ? { id: later.sectionId, title: later.title, today: false } : null;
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
