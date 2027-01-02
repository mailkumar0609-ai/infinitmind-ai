import "server-only";
import { cacheLife } from "next/cache";
import { pageAll } from "@/lib/db/pageAll";
import { getSupabaseAdminServer } from "@/lib/supabaseServer";
import { MAX_BUILDS_PER_DAY } from "@/lib/tests/builder";
import { NEET_UG_PATTERN, SUBJECTS, YEAR_MOCK_FROM, YEAR_MOCK_MIN_ORIGINAL, type SubjectId } from "@/config/neetPattern";
import { sourceName, yearMock, yearSources, type PaperInfo, type PaperQ, type YearSource } from "@/lib/agents/yearMock";

/** Every past-paper question (any status: a damaged one still tells us its chapter) and the papers. Shared, cached. */
async function bank(): Promise<{ qs: PaperQ[]; papers: PaperInfo[] }> {
  "use cache";
  cacheLife("hours");
  const admin = getSupabaseAdminServer();
  type Row = { id: string; paper_id: string; q_no: number | null; subject_id: SubjectId; chapter_id: string | null; status: string; answer: string | null; key_status: string | null };
  const rows = await pageAll<Row>((from, to) =>
    admin
      .from("questions")
      .select("id, paper_id, q_no, subject_id, chapter_id, status, answer, key_status").eq("exam", "neet")
      .eq("source", "pyq")
      .in("subject_id", SUBJECTS)
      .order("id")
      .range(from, to),
  );
  const { data: papers } = await admin.from("papers").select("id, year, exam, paper");
  return {
    qs: rows.map((r) => ({
      id: r.id,
      paperId: r.paper_id,
      qNo: r.q_no,
      subject: r.subject_id,
      chapterId: r.chapter_id,
      live: r.status === "approved" && r.answer !== null && r.key_status !== "disputed" && r.chapter_id !== null,
    })),
    papers: (papers ?? []) as PaperInfo[],
  };
}

export type YearMockOption = YearSource & { name: string; title: string };

const titleOf = (s: YearSource) => `${sourceName(s)} · real paper`;

export async function yearMockOptions(): Promise<YearMockOption[]> {
  const { qs, papers } = await bank();
  return yearSources(qs, papers, NEET_UG_PATTERN.sections, YEAR_MOCK_FROM, YEAR_MOCK_MIN_ORIGINAL).map((s) => ({ ...s, name: sourceName(s), title: titleOf(s) }));
}

/**
 * The student's test for this sitting: reused if they already have it (a retake keeps the same questions), otherwise
 * built (counts toward the daily build limit). Full NEET time and marking.
 */
export async function yearMockTest(studentId: string, key: string): Promise<{ ok: true; testId: string } | { ok: false; error: "errBuildLimit" | "errNotEnough" | "errBuildFailed" }> {
  const opt = (await yearMockOptions()).find((o) => o.key === key);
  if (!opt) return { ok: false, error: "errNotEnough" };
  const admin = getSupabaseAdminServer();
  const mine = await admin.from("tests").select("id").eq("created_for", studentId).like("title", `${opt.title}%`).order("created_at", { ascending: false }).limit(1).maybeSingle();
  if (mine.data) return { ok: true, testId: mine.data.id as string };

  const since = new Date(Date.now() - 24 * 3600 * 1000).toISOString();
  const { count } = await admin.from("tests").select("id", { count: "exact", head: true }).eq("created_for", studentId).is("journey_level", null).gte("created_at", since);
  if ((count ?? 0) >= MAX_BUILDS_PER_DAY) return { ok: false, error: "errBuildLimit" };

  const { qs, papers } = await bank();
  const m = yearMock(key, qs, papers, NEET_UG_PATTERN.sections);
  const wanted = NEET_UG_PATTERN.sections.reduce((a, s) => a + s.questions, 0);
  if (!m || m.ids.length < wanted) return { ok: false, error: "errNotEnough" };
  const fill = m.filled ? ` · ${m.filled} from ${m.fillYears.join(", ")}` : "";
  const { data: test, error } = await admin
    .from("tests")
    .insert({ kind: "mock", pattern_id: NEET_UG_PATTERN.id, title: `${opt.title} (${m.ids.length} questions${fill})`, created_for: studentId, duration_min: NEET_UG_PATTERN.durationMin })
    .select("id")
    .single();
  if (error || !test) return { ok: false, error: "errBuildFailed" };
  const { error: e2 } = await admin.from("test_questions").insert(m.ids.map((question_id, i) => ({ test_id: test.id, question_id, position: i + 1 })));
  if (e2) {
    await admin.from("tests").delete().eq("id", test.id).eq("created_for", studentId);
    return { ok: false, error: "errBuildFailed" };
  }
  return { ok: true, testId: test.id as string };
}

/** The student's best submitted score per sitting (by test title), for the list. */
export async function yearMockScores(studentId: string): Promise<Map<string, { score: number; attemptId: string }>> {
  const admin = getSupabaseAdminServer();
  const { data } = await admin
    .from("attempts")
    .select("id, score, tests!inner(title, created_for)")
    .eq("student_id", studentId)
    .eq("tests.created_for", studentId)
    .like("tests.title", "% · real paper%")
    .not("submitted_at", "is", null);
  const out = new Map<string, { score: number; attemptId: string }>();
  for (const a of (data ?? []) as unknown as { id: string; score: number | null; tests: { title: string } }[]) {
    const title = a.tests.title.replace(/ \(.*$/, "");
    const prev = out.get(title);
    if (a.score !== null && (!prev || a.score > prev.score)) out.set(title, { score: a.score, attemptId: a.id });
  }
  return out;
}
