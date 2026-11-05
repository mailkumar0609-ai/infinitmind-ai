import "server-only";
import { getSupabaseAdminServer } from "@/lib/supabaseServer";
import { classSummary, type ClassSummary, type MemberData } from "@/lib/classes";
import { topMisconception } from "@/lib/agents/misconceptionAgent";
import { addDays, indiaDate } from "@/lib/agents/studyAgent";
import type { Misconception } from "@/lib/misconception";
import type { MarkingResult } from "@/lib/types";

/** Class-level figures for the class OWNER only (checked here). Members' rows are read with the service role and
 * reduced to class totals before anything leaves this function. */
export async function classView(classId: string, ownerId: string): Promise<{ name: string; code: string; summary: ClassSummary } | null> {
  const db = getSupabaseAdminServer();
  const { data: c } = await db.from("classes").select("name, join_code, owner_id").eq("id", classId).maybeSingle();
  if (!c || c.owner_id !== ownerId) return null;
  const { data: members } = await db.from("class_members").select("student_id").eq("class_id", classId).limit(200);
  const ids = (members ?? []).map((m) => m.student_id as string);
  const since = addDays(indiaDate(), -6);
  const sinceIso = new Date(Date.now() - 30 * 86_400_000).toISOString();
  const [missions, mastery, concepts, attempts] = await Promise.all([
    db.from("daily_missions").select("student_id, status").in("student_id", ids).gte("mission_date", since),
    db.from("concept_mastery").select("student_id, concept_id, mastery, attempts_count").in("student_id", ids).gt("attempts_count", 0),
    db.from("concepts").select("id, name_en"),
    db.from("attempts").select("student_id, result").in("student_id", ids).not("result", "is", null).gte("submitted_at", sinceIso).limit(2000),
  ]);
  const name = new Map((concepts.data ?? []).map((x) => [x.id as string, x.name_en as string]));
  const picks = new Map<string, { q: string; o: string }[]>();
  for (const a of attempts.data ?? []) {
    for (const q of (a.result as MarkingResult).questions ?? []) {
      if (q.outcome === "wrong" && q.chosen) picks.set(a.student_id as string, [...(picks.get(a.student_id as string) ?? []), { q: q.questionId, o: q.chosen }]);
    }
  }
  const qids = [...new Set([...picks.values()].flat().map((p) => p.q))].slice(0, 5000);
  const { data: tags } = qids.length ? await db.from("option_misconceptions").select("question_id, label, misconception").in("question_id", qids) : { data: [] };
  const tagOf = new Map((tags ?? []).map((t) => [`${t.question_id}:${t.label}`, t.misconception as Misconception]));
  const data: MemberData[] = ids.map((id) => ({
    missionsDone: (missions.data ?? []).filter((m) => m.student_id === id && m.status === "done").length,
    mastery: Object.fromEntries(
      (mastery.data ?? []).filter((m) => m.student_id === id).map((m) => [name.get(m.concept_id as string) ?? (m.concept_id as string), Number(m.mastery)]),
    ),
    slip: topMisconception((picks.get(id) ?? []).map((p) => tagOf.get(`${p.q}:${p.o}`)).filter((m): m is Misconception => !!m))?.slip ?? null,
  }));
  return { name: c.name as string, code: c.join_code as string, summary: classSummary(data) };
}
