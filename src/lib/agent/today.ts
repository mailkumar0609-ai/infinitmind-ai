import "server-only";
import { getSupabaseServer } from "@/lib/supabaseServer";
import { indiaDate, streak, type FocusConcept, type MissionKind, type PastMission, type Reason } from "@/lib/agents/studyAgent";
import { ensureTodayMission } from "./missions";
import type { TeachPayload } from "./teachServer";

export interface TodayView {
  mission: {
    id: string;
    kind: MissionKind;
    status: PastMission["status"];
    testId: string | null;
    attemptId: string | null;
    focus: FocusConcept[];
    reasons: Reason[];
    reviewCount: number;
    questions: number;
    minutes: number;
    score: number | null;
    maxScore: number | null;
    /** Teach first: today's short lesson from the student's own mistakes (null when there is nothing to teach). */
    teach: TeachPayload | null;
    teachSeen: boolean;
  } | null;
  streak: number;
  week: { date: string; status: PastMission["status"] | "none" }[];
  openAttemptId: string | null;
}

/** Today's mission for the signed-in student (created on the spot if the morning run has not made it yet). */
export async function getToday(studentId: string, tracking: boolean): Promise<TodayView> {
  if (tracking) await ensureTodayMission(studentId);
  const supabase = await getSupabaseServer();
  const today = indiaDate();
  const { data: rows } = await supabase
    .from("daily_missions")
    .select("id, mission_date, kind, status, test_id, attempt_id, focus, reasons, review_count, score, max_score, teach, teach_seen_at, tests(duration_min, test_questions(count))")
    .order("mission_date", { ascending: false })
    .limit(30);
  const missions = rows ?? [];
  const m = missions.find((r) => r.mission_date === today);
  let openAttemptId: string | null = null;
  if (m?.test_id && m.status !== "done") {
    const { data: open } = await supabase.from("attempts").select("id").eq("test_id", m.test_id).is("submitted_at", null).maybeSingle();
    openAttemptId = open?.id ?? null;
  }
  const past: PastMission[] = missions.map((r) => ({ date: r.mission_date, kind: r.kind, status: r.status, focusIds: [] }));
  const byDate = new Map(past.map((p) => [p.date, p.status]));
  const week = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(Date.parse(`${today}T00:00:00Z`) - (6 - i) * 86_400_000).toISOString().slice(0, 10);
    return { date: d, status: byDate.get(d) ?? ("none" as const) };
  });
  const t = m?.tests as unknown as { duration_min: number; test_questions: { count: number }[] } | null;
  return {
    mission: m
      ? {
          id: m.id,
          kind: m.kind,
          status: openAttemptId ? "started" : m.status,
          testId: m.test_id,
          attemptId: m.attempt_id,
          focus: (m.focus as FocusConcept[]) ?? [],
          reasons: (m.reasons as Reason[]) ?? [],
          reviewCount: m.review_count,
          questions: t?.test_questions?.[0]?.count ?? 0,
          minutes: t?.duration_min ?? 0,
          score: m.score,
          maxScore: m.max_score,
          teach: (m.teach as TeachPayload | null) ?? null,
          teachSeen: m.teach_seen_at !== null,
        }
      : null,
    streak: streak(past, today),
    week,
    openAttemptId,
  };
}
