import "server-only";
import { getSupabaseServer } from "@/lib/supabaseServer";
import type { ExamId } from "@/config/neetPattern";
import type { Lang } from "@/lib/i18n";
import type { QuestionResult } from "@/lib/types";
import { mistakeQueue, weakChapters, type AnswerEvent, type DueMistake } from "@/lib/practiceInsights";

/** How many of the student's latest submitted tests feed revision and weak chapters. */
const HISTORY_ATTEMPTS = 200;

export interface PracticeState {
  due: DueMistake[];
  nextDue: string | null;
  tracked: number;
  weak: { chapterId: string; name: string; seen: number; accuracy: number }[];
}

/** Reads only the student's own marked attempts (RLS). */
export async function getPracticeState(studentId: string, lang: Lang, now = new Date(), exam: ExamId = "neet"): Promise<PracticeState> {
  const supabase = await getSupabaseServer();
  const { data } = await supabase
    .from("attempts")
    .select("submitted_at, result, tests!inner(exam)")
    .eq("student_id", studentId)
    .in("tests.exam", exam === "jee-main" ? ["jee-main", "jee-advanced"] : ["neet"])
    .not("submitted_at", "is", null)
    .not("result", "is", null)
    .order("submitted_at", { ascending: false })
    .limit(HISTORY_ATTEMPTS);

  const events: AnswerEvent[] = [];
  const results: QuestionResult[] = [];
  for (const a of data ?? []) {
    const qs = ((a.result as { questions?: QuestionResult[] } | null)?.questions ?? []) as QuestionResult[];
    for (const q of qs) {
      results.push(q);
      if (q.outcome === "correct" || q.outcome === "wrong") events.push({ questionId: q.questionId, at: a.submitted_at as string, correct: q.outcome === "correct" });
    }
  }
  const queue = mistakeQueue(events, now);
  const weakRaw = weakChapters(results);
  let names = new Map<string, string>();
  if (weakRaw.length) {
    const { data: ch } = await supabase.from("chapters").select("id, name_en, name_hi").in("id", weakRaw.map((w) => w.chapterId));
    names = new Map((ch ?? []).map((c) => [c.id as string, ((lang === "hi" && c.name_hi) || c.name_en) as string]));
  }
  return {
    ...queue,
    weak: weakRaw.map((w) => ({ chapterId: w.chapterId, name: names.get(w.chapterId) ?? w.chapterId, seen: w.seen, accuracy: w.accuracy })),
  };
}
