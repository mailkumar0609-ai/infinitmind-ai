import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { JEE_ADVANCED_MOCK, JEE_ADVANCED_PATTERN } from "@/config/neetPattern";
import { advancedTotal, pickAdvancedMock, type AdvancedTotal } from "@/lib/agents/advancedMock";
import { addDays, weekStart } from "@/lib/agents/studyAgent";
import { getSupabaseAdminServer, getSupabaseServer } from "@/lib/supabaseServer";
import type { MarkingResult } from "@/lib/types";
import { mockPool, type AdvancedMockPaper } from "./advancedMockServer";

/** The weekly all-India JEE Advanced mock: the same two papers of official questions for everyone, Monday to Sunday (India). */
const RECENT_WEEKS = 8;
const istMidnight = (date: string) => new Date(Date.parse(`${date}T00:00:00Z`) - 5.5 * 3_600_000);
interface Mock { id: string; tests: [string, string]; closesAt: string }

export async function ensureAdvancedWeekly(db: SupabaseClient = getSupabaseAdminServer()): Promise<Mock | null> {
  const week = weekStart();
  const find = async (): Promise<Mock | null> => {
    const { data } = await db.from("weekly_mocks").select("id, test_id, test2_id, closes_at").eq("week_start", week).eq("exam", "jee-advanced").maybeSingle();
    return data ? { id: data.id, tests: [data.test_id, data.test2_id], closesAt: data.closes_at } : null;
  };
  const now = await find();
  if (now) return now;
  const { data: recent } = await db.from("weekly_mocks").select("test_id, test2_id").eq("exam", "jee-advanced").order("week_start", { ascending: false }).limit(RECENT_WEEKS);
  const before = (recent ?? []).flatMap((r) => [r.test_id, r.test2_id]);
  const { data: tq } = before.length ? await db.from("test_questions").select("question_id").in("test_id", before) : { data: [] };
  const papers = pickAdvancedMock(await mockPool(), new Set((tq ?? []).map((q) => q.question_id as string)));
  if (!papers) return null;
  const label = new Date(`${week}T00:00:00Z`).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
  const ids: string[] = [];
  const undo = async () => void (ids.length && (await db.from("tests").delete().in("id", ids).is("created_for", null)));
  for (const [i, qs] of papers.entries()) {
    const { data: test } = await db.from("tests").insert({ kind: "mock", pattern_id: JEE_ADVANCED_PATTERN.id, title: `All-India JEE Advanced Mock · week of ${label} · Paper ${i + 1}`, created_for: null, duration_min: JEE_ADVANCED_MOCK.durationMin, exam: "jee-advanced" }).select("id").single();
    if (!test) return undo().then(() => null);
    ids.push(test.id as string);
    const { error } = await db.from("test_questions").insert(qs.map((question_id, k) => ({ test_id: test.id, question_id, position: k + 1 })));
    if (error) return undo().then(() => null);
  }
  const { error } = await db.from("weekly_mocks").insert({ week_start: week, exam: "jee-advanced", test_id: ids[0], test2_id: ids[1], opens_at: istMidnight(week).toISOString(), closes_at: istMidnight(addDays(week, 7)).toISOString() });
  // another request made this week's mock first: keep theirs
  if (error) await undo();
  return find();
}

/** Both papers submitted (first attempts, inside the week) → one result with the two scores added. */
export async function recordAdvancedWeekly(db: SupabaseClient, studentId: string, mock: { id: string; test_id: string; test2_id: string; opens_at: string; closes_at: string }): Promise<void> {
  const { data } = await db.from("attempts").select("id, test_id, started_at, submitted_at, result").eq("student_id", studentId).in("test_id", [mock.test_id, mock.test2_id]).order("started_at");
  const first = [mock.test_id, mock.test2_id].map((t) => (data ?? []).find((a) => a.test_id === t));
  if (first.some((a) => !a?.submitted_at || !a.result || Date.parse(a.submitted_at) < Date.parse(mock.opens_at) || Date.parse(a.submitted_at) > Date.parse(mock.closes_at))) return;
  const total = advancedTotal(first.map((a) => a!.result as MarkingResult));
  await db.from("mock_results").upsert({ mock_id: mock.id, student_id: studentId, attempt_id: first[1]!.id, score: total.score, max_score: total.maxScore, submitted_at: first[1]!.submitted_at }, { onConflict: "mock_id,student_id", ignoreDuplicates: true });
}

export interface AdvancedWeeklyView {
  closesAt: string;
  papers: AdvancedMockPaper[];
  total: AdvancedTotal | null;
  rank: { rank: number; participants: number } | null;
}
export async function getAdvancedWeekly(): Promise<AdvancedWeeklyView | null> {
  const mock = await ensureAdvancedWeekly();
  if (!mock) return null;
  const db = await getSupabaseServer();
  const [{ data: attempts }, { data: ranked }] = await Promise.all([
    db.from("attempts").select("id, test_id, submitted_at, result").in("test_id", mock.tests).order("started_at"),
    db.rpc("my_mock_rank", { p_mock: mock.id }),
  ]);
  const results: MarkingResult[] = [];
  const papers = mock.tests.map((testId, i): AdvancedMockPaper => {
    const a = (attempts ?? []).find((x) => x.test_id === testId);
    const r = a?.submitted_at ? (a.result as MarkingResult | null) : null;
    if (r) results.push(r);
    return { testId, paper: i + 1, state: !a ? "new" : a.submitted_at ? "submitted" : "in_progress", attemptId: (a?.id as string) ?? null, score: r?.total.score ?? null, maxScore: r?.total.maxScore ?? null };
  });
  const r = (ranked ?? [])[0] as { rank: number; participants: number } | undefined;
  return { closesAt: mock.closesAt, papers, total: results.length === 2 ? advancedTotal(results) : null, rank: r ? { rank: r.rank, participants: r.participants } : null };
}
