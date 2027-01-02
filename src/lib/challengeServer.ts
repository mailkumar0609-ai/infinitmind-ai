import "server-only";
import { MAX_PLAYERS, CODE_RE, newCode, publicName, ranking, type PlayerResult } from "@/lib/challenge";
import type { ExamId } from "@/config/neetPattern";
import { makeRound, roundOf, type StartOutcome } from "@/lib/journeyServer";
import { getSupabaseAdminServer } from "@/lib/supabaseServer";
import type { Lang } from "@/lib/i18n";
import type { MarkingResult } from "@/lib/types";

/**
 * Challenge a friend: a finished journey round shared by link. Friends get the same questions in the same order as a round
 * of their own. Results of other players are read by the server only, and only for someone who has finished the round.
 */
export interface ChallengeInfo {
  code: string;
  testId: string;
  exam: ExamId;
  chapterId: string;
  level: number;
  questions: number;
  chapterName: Record<Lang, string>;
  open: boolean;
}

export async function getChallenge(code: string): Promise<ChallengeInfo | null> {
  if (!CODE_RE.test(code)) return null;
  const { data } = await getSupabaseAdminServer().from("challenges").select("code, expires_at, tests(id, exam, journey_chapter, journey_level, chapters(name_en, name_hi), test_questions(count))").eq("code", code).maybeSingle();
  const x = data?.tests as unknown as { id: string; exam: string; journey_chapter: string; journey_level: number; chapters: { name_en: string; name_hi: string | null }; test_questions: { count: number }[] } | null;
  if (!data || !x?.chapters) return null;
  return {
    code,
    testId: x.id,
    exam: x.exam === "neet" ? "neet" : "jee-main",
    chapterId: x.journey_chapter,
    level: x.journey_level,
    questions: x.test_questions[0]?.count ?? 0,
    chapterName: { en: x.chapters.name_en, hi: x.chapters.name_hi ?? x.chapters.name_en },
    open: Date.parse(data.expires_at as string) > Date.now(),
  };
}

/** The challenge a round belongs to, if any (either side). */
export async function challengeOfAttempt(attemptId: string, studentId: string): Promise<string | null> {
  const { data } = await getSupabaseAdminServer().from("challenge_players").select("code").eq("attempt_id", attemptId).eq("student_id", studentId).maybeSingle();
  return (data?.code as string) ?? null;
}

/** Make a link for the student's own finished round (the same link when asked again). */
export async function createChallenge(attemptId: string, studentId: string): Promise<string | null> {
  const had = await challengeOfAttempt(attemptId, studentId);
  if (had) return had;
  const round = await roundOf(attemptId); // RLS: own attempts only
  if (!round?.submitted || round.kind !== "journey") return null;
  const admin = getSupabaseAdminServer();
  for (let i = 0; i < 3; i++) {
    const code = newCode();
    const { error } = await admin.from("challenges").insert({ code, test_id: round.testId, created_by: studentId });
    if (error) continue;
    const { error: e2 } = await admin.from("challenge_players").insert({ code, student_id: studentId, attempt_id: attemptId });
    return e2 ? null : code;
  }
  return challengeOfAttempt(attemptId, studentId);
}

export async function joinChallenge(c: ChallengeInfo, student: { id: string; exam: ExamId; lang: Lang }): Promise<StartOutcome | { ok: false; error: "errChallengeFull" }> {
  const admin = getSupabaseAdminServer();
  const { data: players } = await admin.from("challenge_players").select("student_id, attempt_id").eq("code", c.code);
  const mine = (players ?? []).find((p) => p.student_id === student.id);
  if (mine) return { ok: true, attemptId: mine.attempt_id as string };
  if (!c.open || c.exam !== student.exam) return { ok: false, error: "errNotEnough" };
  if ((players ?? []).length >= MAX_PLAYERS) return { ok: false, error: "errChallengeFull" };
  const [{ data: qs }, { data: src }] = await Promise.all([
    admin.from("test_questions").select("question_id").eq("test_id", c.testId).order("position"),
    admin.from("tests").select("title, exam").eq("id", c.testId).single(),
  ]);
  if (!qs?.length || !src) return { ok: false, error: "errNotEnough" };
  const out = await makeRound(student.id, qs.map((q) => q.question_id as string), { title: src.title as string, exam: src.exam as string, journey_chapter: c.chapterId, journey_level: c.level });
  if (!out.ok) return out;
  const { error } = await admin.from("challenge_players").insert({ code: c.code, student_id: student.id, attempt_id: out.attemptId });
  return error ? { ok: false, error: "errBuildFailed" } : out;
}

export interface ChallengeView {
  /** this student's attempt in the challenge, if they joined */
  attemptId: string | null;
  finished: boolean;
  /** empty until this student has finished */
  players: ReturnType<typeof ranking>;
}

export async function challengeView(code: string, studentId: string): Promise<ChallengeView> {
  const admin = getSupabaseAdminServer();
  const { data } = await admin.from("challenge_players").select("student_id, attempt_id, attempts(submitted_at, result)").eq("code", code).order("joined_at");
  const rows = (data ?? []) as unknown as { student_id: string; attempt_id: string; attempts: { submitted_at: string | null; result: MarkingResult | null } | null }[];
  const mine = rows.find((r) => r.student_id === studentId);
  const finished = Boolean(mine?.attempts?.result);
  if (!finished) return { attemptId: mine?.attempt_id ?? null, finished: false, players: [] };
  const { data: names } = await admin.from("profiles").select("id, display_name, is_minor").in("id", rows.map((r) => r.student_id));
  const of = new Map((names ?? []).map((n) => [n.id as string, n]));
  const players = rows.map((r): PlayerResult => {
    const n = of.get(r.student_id);
    const res = r.attempts?.result ?? null;
    return {
      me: r.student_id === studentId,
      name: publicName((n?.display_name as string | null) ?? null, (n?.is_minor as boolean | null) ?? null),
      right: res ? res.total.correct : null,
      marks: res ? res.questions.map((q) => (q.outcome === "correct" ? "right" : q.outcome === "wrong" ? "wrong" : "blank")) : [],
    };
  });
  return { attemptId: mine!.attempt_id, finished, players: ranking(players) };
}
