import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { ExamPattern } from "@/config/neetPattern";
import { buildCoachReport, type CoachReport, type MasteryState, type QuestionConcept } from "@/lib/agents/coach";
import type { MarkingResult } from "@/lib/types";
import { applyLineMastery } from "@/lib/lines/server";

/**
 * Run the Coach for a freshly marked attempt (service role): store the diagnosis on attempts.coach_report and,
 * the first time only, update concept_mastery. Never throws: feedback must not block marking.
 */
export async function applyCoach(
  admin: SupabaseClient,
  attempt: { id: string; studentId: string; previousReport: CoachReport | null },
  result: MarkingResult,
  pattern: ExamPattern,
  timedOut: boolean,
): Promise<void> {
  try {
    const ids = result.questions.map((q) => q.questionId);
    const { data: linkRows, error: e1 } = await admin
      .from("question_concepts")
      .select("question_id, concept_id, weight")
      .in("question_id", ids);
    if (e1) throw e1;
    const links: QuestionConcept[] = (linkRows ?? []).map((l) => ({
      questionId: l.question_id as string,
      conceptId: l.concept_id as string,
      weight: Number(l.weight),
    }));
    const conceptIds = [...new Set(links.map((l) => l.conceptId))];
    const { data: rows, error: e2 } = conceptIds.length
      ? await admin
          .from("concept_mastery")
          .select("concept_id, mastery, attempts_count")
          .eq("student_id", attempt.studentId)
          .in("concept_id", conceptIds)
      : { data: [], error: null };
    if (e2) throw e2;
    const prior = new Map<string, MasteryState>(
      (rows ?? []).map((r) => [r.concept_id as string, { mastery: Number(r.mastery), attempts: Number(r.attempts_count) }]),
    );

    const applyMastery = !attempt.previousReport?.masteryApplied;
    const { report, mastery } = buildCoachReport(result, links, prior, {
      correctMarks: pattern.marking.correct,
      wrongMarks: pattern.marking.wrong,
      timedOut,
      applyMastery,
    });

    if (applyMastery && report.conceptChanges.length > 0) {
      const now = new Date().toISOString();
      const { error } = await admin.from("concept_mastery").upsert(
        report.conceptChanges.map((c) => ({
          student_id: attempt.studentId,
          concept_id: c.conceptId,
          mastery: c.after,
          attempts_count: mastery.get(c.conceptId)!.attempts,
          updated_at: now,
        })),
        { onConflict: "student_id,concept_id" },
      );
      if (error) throw error;
    }
    if (applyMastery) {
      try {
        await applyLineMastery(admin, attempt.studentId, result);
      } catch (e) {
        console.error(`[coach] line mastery for attempt ${attempt.id}:`, (e as Error).message);
      }
    }
    await admin.from("attempts").update({ coach_report: report }).eq("id", attempt.id).eq("student_id", attempt.studentId);
  } catch (e) {
    console.error(`[coach] attempt ${attempt.id}:`, (e as Error).message);
  }
}
