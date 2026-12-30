// Builds the lesson jobs of one chapter from the database (night job lessonServer.ts, scripts/lessons/*).
import type { SupabaseClient } from "@supabase/supabase-js";
import { numberLessonSources, pickDepth, type LessonInput } from "@/lib/agents/lesson";
import { groupOf, type SubjectId } from "@/config/neetPattern";
import { sectionMisconceptions } from "@/lib/agents/teachingLayer";
import { chapterMisconceptions } from "@/lib/agent/trapServer";

export type Job = { section_id: string; chapter_id: string; input: LessonInput };

export async function loadJobs(db: SupabaseClient, chapter: string, only?: string): Promise<Job[]> {
  const [{ data: ch }, { data: secs }, { data: chunks }, { data: depth }, { data: pyq }] = await Promise.all([
    db.from("chapters").select("id, name_en, ncert_class, ncert_chapter_no, subject_id").eq("id", chapter).single(),
    db.from("ncert_sections").select("id, section_no, title_en, in_current_syllabus").eq("chapter_id", chapter).order("id"),
    db.from("ncert_chunks").select("id, section_id, heading, content, seq").eq("chapter_id", chapter).eq("language", "en").order("seq"),
    db.from("depth_passages").select("id, section, content, credit, url").eq("chapter_id", chapter).limit(400),
    db.from("questions").select("stem_en, papers(year), question_options(label, text_en)").eq("exam", "neet").eq("source", "pyq").eq("status", "approved").eq("chapter_id", chapter).eq("has_diagram", false).limit(60),
  ]);
  if (!ch) throw new Error("unknown chapter");
  const examples = (pyq ?? [])
    .map((q) => ({
      year: ((q.papers as unknown as { year: number } | null)?.year ?? null) as number | null,
      stem: String(q.stem_en ?? ""),
      options: Object.fromEntries(((q.question_options ?? []) as { label: string; text_en: string | null }[]).map((o) => [o.label, o.text_en ?? ""])),
    }))
    .filter((q) => q.stem.length > 20 && Object.keys(q.options).length === 4)
    .sort((a, b) => (b.year ?? 0) - (a.year ?? 0))
    .slice(0, 3);
  // the mistake map of this section (only when one section is asked for): confusions that its linked past questions test
  let slips: string[] = [];
  if (only) {
    const groups = await chapterMisconceptions(db, chapter).catch(() => []);
    if (groups.length) {
      const { data: lines } = await db.from("ncert_lines").select("id").eq("section_id", only).limit(300);
      const ids = (lines ?? []).map((l) => l.id as string);
      const { data: links } = ids.length ? await db.from("question_lines").select("question_id").in("line_id", ids) : { data: [] as { question_id: string }[] };
      slips = sectionMisconceptions(groups, new Set((links ?? []).map((l) => l.question_id as string)), 3).map((m) => `${m.name.replace(/[.:]?$/, ".")} ${m.fix}`);
    }
  }
  return (secs ?? [])
    .filter((s) => s.in_current_syllabus !== false && (!only || s.id === only))
    .map((s) => {
      const own = (chunks ?? []).filter((c) => c.section_id === s.id);
      const text = own.map((c) => c.content).join(" ");
      const extra = pickDepth(text, (depth ?? []).map((d) => ({ ref: d.id, heading: d.section, text: d.content, credit: d.credit, url: d.url })));
      return {
        section_id: s.id,
        chapter_id: chapter,
        input: {
          subject: groupOf(ch.subject_id as SubjectId),
          chapterName: `Class ${ch.ncert_class}, Chapter ${ch.ncert_chapter_no} (${ch.name_en})`,
          sectionTitle: `${s.section_no} ${s.title_en}`,
          sources: numberLessonSources(own.map((c) => ({ ref: c.id, heading: c.heading, text: c.content })), extra, 3, slips),
          examples,
        },
      };
    })
    .filter((j) => j.input.sources.some((x) => x.kind === "ncert"));
}
