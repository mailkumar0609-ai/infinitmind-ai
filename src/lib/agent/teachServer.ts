import "server-only";
import { cleanLine, usableLine } from "@/lib/ncertLineQuality";
import type { SupabaseClient } from "@supabase/supabase-js";
import { pageAll } from "@/lib/db/pageAll";
import { dueRetests, pickExample, pickRetestQuestions, pickTeachLines, type Tier, type WrongAnswer } from "@/lib/agents/teachFirst";

/**
 * Builds the "learn first" part of a daily mission (src/lib/agents/teachFirst.ts) with the service role, always for
 * one student. Everything shown comes from approved material: NCERT line text, approved revision cards, approved past
 * questions with their official key. Returns the lesson to store with the mission and the re-check questions to add.
 */

export interface TeachPayload {
  lines: { id: string; text: string; chapterId: string; section: string | null; tier: Tier; asked: number; missed: number; card: { prompt: string; answer: string } | null }[];
  example: { questionId: string; stem: string; stemHi: string | null; options: { label: string; text: string; textHi: string | null }[]; chosen: string | null; answer: string; lineId: string | null; hasDiagram: boolean } | null;
  /** The slip the student keeps making (misconception agent), if any. */
  trap: string | null;
  /** Lines re-checked today with a fresh question, and the day they were taught. */
  retest: { lineId: string; questionId: string; taughtOn: string; text: string }[];
}

/** Lines taught and re-checked on earlier days, from the stored lessons. */
export function teachHistory(missions: { mission_date: string; teach: unknown }[]) {
  const taught = new Map<string, string>();
  const retested = new Set<string>();
  for (const m of missions) {
    const t = m.teach as TeachPayload | null;
    if (!t) continue;
    for (const l of t.lines ?? []) if (!taught.has(l.id) || taught.get(l.id)! > m.mission_date) taught.set(l.id, m.mission_date);
    for (const r of t.retest ?? []) retested.add(r.lineId);
  }
  return { taught, retested };
}

export async function buildTeach(
  db: SupabaseClient,
  x: {
    today: string;
    focusChapters: string[];
    wrongs: WrongAnswer[];
    questionLines: Map<string, { lineId: string; tier: Tier }[]>;
    statusOf: (lineId: string) => "unseen" | "practised" | "mastered" | "fading";
    taught: Map<string, string>;
    retested: Set<string>;
    seen: Set<string>;
    missionIds: string[];
    trap: string | null;
  },
): Promise<{ teach: TeachPayload | null; retestIds: string[] }> {
  const focus = [...new Set(x.focusChapters)].slice(0, 2);
  // re-checks: fresh questions on lines taught a few days ago (any chapter)
  const due = dueRetests(x.taught, x.retested, x.today);
  const questionsOfLine = new Map<string, string[]>();
  if (due.length) {
    const want = new Set(due);
    for (const [qid, ls] of x.questionLines) for (const l of ls) if (want.has(l.lineId)) questionsOfLine.set(l.lineId, [...(questionsOfLine.get(l.lineId) ?? []), qid]);
  }
  const retest = pickRetestQuestions(due, questionsOfLine, x.seen, new Set(x.missionIds));

  let picked: { lineId: string; missed: number }[] = [];
  const facts = new Map<string, { chapterId: string; tier: Tier; asked: number; text: string; section_id: string }>();
  if (focus.length) {
    // every line of the focus chapters (the database returns at most 1000 rows per request, so page through them)
    const rows = await pageAll<{ id: string; chapter_id: string; tier: string; asked: number; text: string; section_id: string }>((f, t) =>
      db.from("ncert_lines").select("id, chapter_id, tier, asked, text, section_id").in("chapter_id", focus).in("tier", ["gold", "high", "core"]).order("id").range(f, t),
    );
    // only lines that read as a fact on their own (no flattened equations, questions, captions or worked examples)
    for (const r of rows ?? []) if (usableLine(r.text as string)) facts.set(r.id as string, { chapterId: r.chapter_id as string, tier: r.tier as Tier, asked: Number(r.asked), text: cleanLine(r.text as string, r.id as string), section_id: r.section_id as string });
    picked = pickTeachLines({
      today: x.today,
      focusChapters: focus,
      wrongs: x.wrongs,
      linesOfQuestion: x.questionLines,
      lineFacts: facts,
      statusOf: x.statusOf,
      chapterLines: [...facts.keys()],
      taught: x.taught,
    }).filter((p) => facts.has(p.lineId)); // a line without its facts cannot be taught (was a crash: "reading 'section_id'")
  }
  const ex = focus.length ? pickExample({ wrongs: x.wrongs, linesOfQuestion: x.questionLines, focusChapters: focus }, picked) : null;
  if (!picked.length && !ex && !retest.length) return { teach: null, retestIds: [] };

  const retestText = retest.length ? await db.from("ncert_lines").select("id, text").in("id", retest.map((r) => r.lineId)) : { data: [] as { id: string; text: string }[] };
  const [sections, cards, q, opts] = await Promise.all([
    picked.length ? db.from("ncert_sections").select("id, section_no, title_en").in("id", [...new Set(picked.map((p) => facts.get(p.lineId)!.section_id))]) : Promise.resolve({ data: [] }),
    picked.length ? db.from("line_cards").select("line_id, prompt, answer").eq("status", "approved").in("line_id", picked.map((p) => p.lineId)) : Promise.resolve({ data: [] }),
    ex ? db.from("questions").select("id, stem_en, stem_hi, answer, has_diagram, status").eq("id", ex.questionId).maybeSingle() : Promise.resolve({ data: null }),
    ex ? db.from("question_options").select("label, text_en, text_hi").eq("question_id", ex.questionId).order("label") : Promise.resolve({ data: [] }),
  ]);
  const sec = new Map((sections.data ?? []).map((s: { id: string; section_no: string; title_en: string }) => [s.id, `${s.section_no} ${s.title_en}`]));
  const card = new Map<string, { prompt: string; answer: string }>();
  for (const c of (cards.data ?? []) as { line_id: string; prompt: string; answer: string }[]) if (!card.has(c.line_id)) card.set(c.line_id, { prompt: c.prompt, answer: c.answer });
  const question = q.data as { id: string; stem_en: string; stem_hi: string | null; answer: string | null; has_diagram: boolean; status: string } | null;
  const options = (opts.data ?? []) as { label: string; text_en: string; text_hi: string | null }[];

  const teach: TeachPayload = {
    lines: picked.map((p) => {
      const f = facts.get(p.lineId)!;
      return { id: p.lineId, text: f.text, chapterId: f.chapterId, section: sec.get(f.section_id) ?? null, tier: f.tier, asked: f.asked, missed: p.missed, card: card.get(p.lineId) ?? null };
    }),
    // only an approved question with an official key and all four options is shown as a worked example
    example:
      ex && question && question.status === "approved" && question.answer && ["A", "B", "C", "D"].includes(question.answer) && options.length === 4
        ? {
            questionId: question.id,
            stem: question.stem_en,
            stemHi: question.stem_hi,
            options: options.map((o) => ({ label: o.label, text: o.text_en, textHi: o.text_hi })),
            chosen: ex.chosen,
            answer: question.answer,
            lineId: ex.lineId,
            hasDiagram: question.has_diagram,
          }
        : null,
    trap: x.trap,
    retest: retest.map((r) => ({ lineId: r.lineId, questionId: r.questionId, taughtOn: x.taught.get(r.lineId) ?? x.today, text: cleanLine(((retestText.data ?? []) as { id: string; text: string }[]).find((l) => l.id === r.lineId)?.text ?? "") })),
  };
  if (!teach.lines.length && !teach.example && !teach.retest.length) return { teach: null, retestIds: [] };
  return { teach, retestIds: retest.map((r) => r.questionId) };
}
