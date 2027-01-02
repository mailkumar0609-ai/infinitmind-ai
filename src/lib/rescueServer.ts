import "server-only";
import type { ExamId } from "@/config/neetPattern";
import type { Lang } from "@/lib/i18n";
import { makeRound, openRound, type StartOutcome } from "@/lib/journeyServer";
import { RESCUE_DAYS, RESCUE_SIZE, rescueFrom, type Rescue, type RescueKind } from "@/lib/rescue";
import { getSupabaseAdminServer, getSupabaseServer } from "@/lib/supabaseServer";
import type { CoachReport } from "@/lib/agents/coach";
import type { MarkingResult } from "@/lib/types";

/** Lost marks of the signed-in student, from their own marked tests (RLS). No AI. */
export async function getRescue(studentId: string, exam: ExamId, now = new Date()): Promise<Rescue> {
  const db = await getSupabaseServer();
  const { data, error } = await db
    .from("attempts")
    .select("submitted_at, result, coach_report, tests!inner(exam)")
    .eq("student_id", studentId)
    .in("tests.exam", exam === "jee-main" ? ["jee-main", "jee-advanced"] : ["neet"])
    .not("result", "is", null)
    .gte("submitted_at", new Date(now.getTime() - RESCUE_DAYS * 86_400_000).toISOString())
    .order("submitted_at", { ascending: false })
    .limit(300);
  if (error) throw new Error("Could not load the tests");
  return rescueFrom(
    (data ?? []).map((a) => {
      const r = a.result as MarkingResult;
      return { at: a.submitted_at as string, attemptRate: r.attemptRate ?? 0, questions: r.questions ?? [], why: new Map(((a.coach_report as CoachReport | null)?.diagnoses ?? []).map((d) => [d.questionId, d.type])) };
    }),
    now,
  );
}

const TITLE: Record<RescueKind, Record<Lang, string>> = {
  sure: { en: "Rescue: sure but wrong", hi: "अंक वापस: पक्का था पर गलत" },
  slip: { en: "Rescue: slips", hi: "अंक वापस: जल्दबाज़ी की गलतियाँ" },
  gap: { en: "Rescue: not learnt yet", hi: "अंक वापस: अभी नहीं आता" },
  blank: { en: "Rescue: left blank", hi: "अंक वापस: छोड़े गए" },
};

/** A round of up to five of the student's own lost questions of one kind. One exam per round (estimates stay separate). */
export async function startRescueRound(student: { id: string; exam: ExamId; lang: Lang }, kind: RescueKind): Promise<StartOutcome> {
  const open = await openRound(student.id, { rescue: kind });
  if (open) return { ok: true, attemptId: open };
  const ready = (await getRescue(student.id, student.exam)).groups.find((g) => g.kind === kind)?.ready.slice(0, 100) ?? [];
  if (!ready.length) return { ok: false, error: "errNotEnough" };
  const { data } = await getSupabaseAdminServer().from("questions").select("id, exam").in("id", ready).eq("status", "approved").neq("key_status", "disputed");
  const examOf = new Map((data ?? []).map((q) => [q.id as string, q.exam as string]));
  const usable = ready.filter((id) => examOf.has(id));
  if (!usable.length) return { ok: false, error: "errNotEnough" };
  const exam = examOf.get(usable[0])!;
  return makeRound(student.id, usable.filter((id) => examOf.get(id) === exam).slice(0, RESCUE_SIZE), { title: TITLE[kind][student.lang], exam, rescue: kind });
}
