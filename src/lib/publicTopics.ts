import "server-only";
import { cacheLife } from "next/cache";
import { getSupabaseAdminServer } from "@/lib/supabaseServer";
import { SUBJECTS, type SubjectId } from "@/config/neetPattern";
import { pageAll } from "@/lib/db/pageAll";

/**
 * Public topic pages (search engines, no sign-in). Only facts: the chapter, how many past NEET/AIPMT questions came
 * from it and in which years. No question text, answers or explanations leave the app here (CLAUDE.md rules 4 and 6).
 */
export interface PublicTopic {
  id: string;
  subject: SubjectId;
  ncertClass: number;
  chapterNo: number;
  name: string;
  questions: number;
  firstYear: number | null;
  lastYear: number | null;
  years: number;
}

export async function getPublicTopics(): Promise<PublicTopic[]> {
  "use cache";
  cacheLife("days");
  // A build without database settings (CI) renders empty pages instead of failing.
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY) return [];
  const db = getSupabaseAdminServer();
  const { data: chapters } = await db
    .from("chapters")
    .select("id, subject_id, ncert_class, ncert_chapter_no, name_en")
    .in("subject_id", SUBJECTS)
    .eq("in_current_syllabus", true)
    .order("ncert_class")
    .order("ncert_chapter_no");
  const rows = await pageAll<{ chapter_id: string; papers: { year: number } | { year: number }[] | null }>((from, to) =>
    db
      .from("questions")
      .select("chapter_id, papers!inner(year)").eq("exam", "neet")
      .eq("status", "approved")
      .eq("source", "pyq")
      .not("chapter_id", "is", null)
      .order("id")
      .range(from, to),
  );
  const years = new Map<string, number[]>();
  for (const r of rows) {
    const p = Array.isArray(r.papers) ? r.papers[0] : r.papers;
    if (!p) continue;
    const list = years.get(r.chapter_id) ?? [];
    list.push(p.year);
    years.set(r.chapter_id, list);
  }
  return (chapters ?? []).map((c) => {
    const ys = years.get(c.id) ?? [];
    return {
      id: c.id as string,
      subject: c.subject_id as SubjectId,
      ncertClass: c.ncert_class as number,
      chapterNo: c.ncert_chapter_no as number,
      name: c.name_en as string,
      questions: ys.length,
      firstYear: ys.length ? Math.min(...ys) : null,
      lastYear: ys.length ? Math.max(...ys) : null,
      years: new Set(ys).size,
    };
  });
}

export const SUBJECT_LABEL: Record<SubjectId, string> = { physics: "Physics", chemistry: "Chemistry", botany: "Botany", zoology: "Zoology", mathematics: "Mathematics" };
export const siteUrl = () => (process.env.APP_URL || "https://infinitemindai.live").replace(/\/$/, "");
