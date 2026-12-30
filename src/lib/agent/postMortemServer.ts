import "server-only";
import { getSupabaseAdminServer } from "@/lib/supabaseServer";
import { getReport, type ReviewQuestion } from "@/lib/tests/report";
import { createQuestionListTest, getExamPool } from "@/lib/tests/builder";
import { postMortem, type PmItem, type PostMortem } from "@/lib/agents/postMortem";
import type { Lang } from "@/lib/i18n";

/** Statistics are used once enough students answered (same bar as the learning system). */
const MIN_N = 5;
export const PM_MIN_QUESTIONS = 45;

export interface PmView {
  attemptId: string;
  title: string;
  pm: PostMortem;
  items: (PmItem & { q: ReviewQuestion; retryId: string | null })[];
}

/** The post-mortem of one of the student's own full mocks, with one new similar question per mistake. */
export async function postMortemFor(studentId: string, attemptId: string, lang: Lang): Promise<PmView | null> {
  const rep = await getReport(attemptId, studentId, lang);
  if (rep.kind !== "ok" || rep.data.questions.length < PM_MIN_QUESTIONS) return null;
  const r = rep.data;
  const admin = getSupabaseAdminServer();
  const ids = r.questions.map((q) => q.questionId);
  const { data: stats } = await admin.from("question_stats").select("question_id, p_correct, n").in("question_id", ids);
  const p = new Map((stats ?? []).filter((s) => Number(s.n) >= MIN_N).map((s) => [s.question_id as string, Number(s.p_correct)]));
  const pm = postMortem(
    r.questions.map((q) => ({ questionId: q.questionId, chapterId: q.chapterId, outcome: q.outcome, timeTakenSec: q.timeTakenSec, mistake: q.mistake, pCorrect: p.get(q.questionId) ?? null })),
  );
  const jee = r.questions.some((q) => q.pictureOnly);
  const retry = jee
    ? await sameChapterJee(studentId, pm.items.map((i) => r.questions.find((q) => q.questionId === i.questionId)!), new Set(ids))
    : await similarQuestions(pm.items.map((i) => i.questionId), new Set(ids));
  const byId = new Map(r.questions.map((q) => [q.questionId, q]));
  return { attemptId, title: r.title, pm, items: pm.items.map((i) => ({ ...i, q: byId.get(i.questionId)!, retryId: retry.get(i.questionId) ?? null })) };
}

/** JEE: another official JEE Main question of the same chapter, one the student has not answered yet when there is one. */
async function sameChapterJee(studentId: string, items: Pick<ReviewQuestion, "questionId" | "chapterId">[], exclude: Set<string>): Promise<Map<string, string>> {
  const pool = (await getExamPool("jee-main", studentId)).sort((a, b) => Number(a.seen) - Number(b.seen) || a.id.localeCompare(b.id));
  const used = new Set(exclude);
  const out = new Map<string, string>();
  for (const i of items) {
    const pick = pool.find((q) => q.chapterId === i.chapterId && !used.has(q.id));
    if (!pick) continue;
    out.set(i.questionId, pick.id);
    used.add(pick.id);
  }
  return out;
}

/** For each question: another approved question on the same NCERT line(s), not in the mock, each used once. */
async function similarQuestions(qids: string[], exclude: Set<string>): Promise<Map<string, string>> {
  const db = getSupabaseAdminServer();
  const out = new Map<string, string>();
  if (!qids.length) return out;
  const { data: own } = await db.from("question_lines").select("question_id, line_id, score").in("question_id", qids).order("score", { ascending: false });
  const linesOf = new Map<string, string[]>();
  for (const r of own ?? []) linesOf.set(r.question_id as string, [...(linesOf.get(r.question_id as string) ?? []), r.line_id as string]);
  const allLines = [...new Set([...linesOf.values()].flat())];
  if (!allLines.length) return out;
  const { data: others } = await db.from("question_lines").select("question_id, line_id, questions!inner(status)").in("line_id", allLines).eq("questions.status", "approved").limit(2000);
  const byLine = new Map<string, string[]>();
  for (const r of others ?? []) byLine.set(r.line_id as string, [...(byLine.get(r.line_id as string) ?? []), r.question_id as string]);
  const used = new Set(exclude);
  for (const q of qids) {
    for (const line of linesOf.get(q) ?? []) {
      const pick = (byLine.get(line) ?? []).sort().find((x) => !used.has(x));
      if (pick) {
        out.set(q, pick);
        used.add(pick);
        break;
      }
    }
  }
  return out;
}

/** "Retry these" test: the similar new questions, at a calm 1.5 minutes each. */
export async function postMortemRetryTest(studentId: string, attemptId: string, lang: Lang) {
  const v = await postMortemFor(studentId, attemptId, lang);
  const ids = (v?.items ?? []).map((i) => i.retryId).filter((x): x is string => !!x);
  const jee = (v?.items ?? []).some((i) => i.q.pictureOnly);
  if (ids.length < 3) return { ok: false as const, error: "errNotEnough" as const };
  return createQuestionListTest(studentId, ids, `Mock post-mortem retry`, jee ? undefined : 1.5, jee ? "jee-main" : "neet");
}
