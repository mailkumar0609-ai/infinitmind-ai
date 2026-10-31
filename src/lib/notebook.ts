import "server-only";
import { getSupabaseServer } from "@/lib/supabaseServer";
import { SUBJECTS, type SubjectId } from "@/config/neetPattern";
import type { OptionLabel, QuestionResult } from "@/lib/types";
import type { TrapTag } from "@/lib/questionTags";

/**
 * Mistake notebook: every question the student got wrong in submitted tests, newest first. Reads the student's own
 * attempts (RLS), so only their data is used; the answers come from the Marker's stored result, as in the report.
 */
export interface NotebookItem {
  questionId: string;
  subject: SubjectId;
  chosen: OptionLabel;
  answer: OptionLabel;
  attemptId: string;
  testTitle: string;
  stem: string;
  stemHi: string | null;
  traps: TrapTag[];
}

export const NOTEBOOK_LIMIT = 100;

export async function getNotebook(studentId: string): Promise<NotebookItem[]> {
  const supabase = await getSupabaseServer();
  const { data: attempts } = await supabase
    .from("attempts")
    .select("id, submitted_at, result, tests(title)")
    .eq("student_id", studentId)
    .not("submitted_at", "is", null)
    .not("result", "is", null)
    .order("submitted_at", { ascending: false })
    .limit(50);

  const wrong: NotebookItem[] = [];
  for (const a of attempts ?? []) {
    const results = ((a.result as { questions?: QuestionResult[] } | null)?.questions ?? []) as QuestionResult[];
    const testTitle = (a.tests as unknown as { title: string } | null)?.title ?? "";
    for (const r of results) {
      if (r.outcome !== "wrong" || !r.chosen || typeof r.answer !== "string" || !SUBJECTS.includes(r.subject)) continue;
      wrong.push({ questionId: r.questionId, subject: r.subject, chosen: r.chosen, answer: r.answer as OptionLabel, attemptId: a.id as string, testTitle, stem: "", stemHi: null, traps: [] });
      if (wrong.length >= NOTEBOOK_LIMIT) break;
    }
    if (wrong.length >= NOTEBOOK_LIMIT) break;
  }
  if (wrong.length === 0) return [];

  const ids = [...new Set(wrong.map((w) => w.questionId))];
  const { data: qs } = await supabase.from("questions").select("id, stem_en, stem_hi").in("id", ids);
  const stems = new Map((qs ?? []).map((q) => [q.id as string, q]));
  const { data: tagRows } = await supabase.from("question_tags").select("question_id, tag").in("question_id", ids);
  const traps = new Map<string, TrapTag[]>();
  for (const r of tagRows ?? []) traps.set(r.question_id as string, [...(traps.get(r.question_id as string) ?? []), r.tag as TrapTag]);
  return wrong.map((w) => {
    const q = stems.get(w.questionId);
    return { ...w, stem: (q?.stem_en as string) ?? "", stemHi: (q?.stem_hi as string | null) ?? null, traps: traps.get(w.questionId) ?? [] };
  });
}
