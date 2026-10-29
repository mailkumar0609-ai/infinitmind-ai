import "server-only";
import { getSupabaseServer } from "@/lib/supabaseServer";
import { SUBJECTS, groupOf, type SubjectId } from "@/config/neetPattern";
import { examYearFor } from "@/config/tracks";
import { courseStart, planCourse, type CourseChapter, type CoursePlan } from "@/lib/agents/course";
import { indiaDate } from "@/lib/agents/studyAgent";
import type { StudentProfile } from "@/lib/auth/dal";
import type { Lang } from "@/lib/i18n";
import profiles from "../../../data/processed/neet_profiles.json";

type Profile = { questions: number; recent: number };
const NEET = profiles as Record<string, Profile>;

/** How much NEET asks a chapter: all past questions, recent papers (2021+) counted 3 times. Unasked chapters get 1. */
export const chapterWeight = (id: string) => (NEET[id] ? NEET[id].questions + 2 * NEET[id].recent : 0) || 1;

/** The student's whole course to NEET, or null when they have not said which stage they are in. */
export async function getCourse(userId: string, profile: StudentProfile, lang: Lang): Promise<CoursePlan | null> {
  if (!profile.studyStage) return null;
  const supabase = await getSupabaseServer();
  const [{ data: chapters, error }, { data: me }] = await Promise.all([
    supabase
      .from("chapters")
      .select("id, subject_id, ncert_class, ncert_chapter_no, name_en, name_hi")
      .in("subject_id", SUBJECTS)
      .eq("in_current_syllabus", true),
    supabase.from("profiles").select("created_at").eq("id", userId).maybeSingle(),
  ]);
  if (error) throw new Error("Could not load chapters");
  const today = indiaDate();
  const examYear = examYearFor(profile.studyStage, profile.targetYear, new Date(`${today}T00:00:00Z`));
  const joined = me?.created_at ? indiaDate(new Date(me.created_at)) : today;
  const list: CourseChapter[] = (chapters ?? []).map((c) => ({
    id: c.id,
    name: (lang === "hi" && c.name_hi) || c.name_en,
    group: groupOf(c.subject_id as SubjectId),
    ncertClass: Number(c.ncert_class),
    chapterNo: Number(c.ncert_chapter_no),
    weight: chapterWeight(c.id),
  }));
  return planCourse({ stage: profile.studyStage, examYear, start: courseStart(profile.studyStage, examYear, joined), today, chapters: list, dailyHours: profile.dailyStudyHours ?? undefined });
}
