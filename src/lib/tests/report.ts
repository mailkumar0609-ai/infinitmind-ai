import "server-only";
import { getSupabaseServer } from "@/lib/supabaseServer";
import { getPattern, type ExamPattern } from "@/config/neetPattern";
import { isOptionLabel } from "@/lib/player";
import {
  chapterTable,
  passagesToShow,
  sectionsToRevise,
  type ChapterRow,
  type SectionRef,
  type SectionToRevise,
} from "@/lib/report";
import type { Lang } from "@/lib/i18n";
import type { MarkingResult, MistakeType, OptionLabel, QuestionResult } from "@/lib/types";
import { ensureCoach, finishAttempt } from "./data";
import type { CoachReport } from "@/lib/agents/coach";

/**
 * Report card for one submitted attempt. Everything is read AS the student (RLS): the marks and answer
 * keys come from the student's own attempts.result, written by the Marker on submit.
 */

export interface ReviewQuestion extends QuestionResult {
  n: number;
  stemEn: string;
  stemHi: string | null;
  diagramUrl: string | null;
  pictureOnly?: boolean;
  diagramUrlHi?: string | null;
  ncertRef: string | null;
  chapterName: string | null;
  section: SectionRef | null;
  /** Why this question cost marks, from the Coach (S14). */
  mistake: MistakeType | null;
  /** NCERT passages this question tests (S12), best first; empty when the link is not confident. */
  passages: Passage[];
  options: { label: OptionLabel; textEn: string; textHi: string | null }[];
}

export interface Passage {
  id: string;
  heading: string;
  content: string;
  chapterId: string;
}

interface LinkRow {
  question_id: string;
  rank: number;
  score: number | null;
  linked_by: string | null;
  ncert_chunks: { id: string; heading: string | null; content: string; chapter_id: string } | null;
}

export interface ReportData {
  coach: CoachReport | null;
  attemptId: string;
  testId: string;
  title: string;
  submittedAt: string;
  pattern: ExamPattern;
  result: MarkingResult;
  chapters: ChapterRow[];
  revise: SectionToRevise[];
  chapterNames: Map<string, string>;
  questions: ReviewQuestion[];
}

interface QRow {
  position: number;
  questions: {
    id: string;
    stem_en: string;
    stem_hi: string | null;
    diagram_path: string | null;
    diagram_path_hi: string | null;
    picture_only: boolean;
    ncert_ref: string | null;
    question_options: { label: string; text_en: string; text_hi: string | null }[];
  } | null;
}

interface SecRow {
  question_id: string;
  score: number | null;
  ncert_sections: { id: string; section_no: string; title_en: string; chapter_id: string } | null;
}

export type ReportOutcome = { kind: "ok"; data: ReportData } | { kind: "missing" } | { kind: "open" };

export async function getReport(attemptId: string, studentId: string, lang: Lang): Promise<ReportOutcome> {
  const supabase = await getSupabaseServer();
  const readAttempt = () =>
    supabase
      .from("attempts")
      .select("id, test_id, submitted_at, result, coach_report, tests(title, pattern_id)")
      .eq("id", attemptId)
      .maybeSingle();

  let { data: a } = await readAttempt();
  if (!a) return { kind: "missing" };
  if (!a.submitted_at) return { kind: "open" };
  if (!a.result) {
    // Closed before marking existed (or marking failed last time): mark it now.
    await finishAttempt(attemptId, studentId);
    ({ data: a } = await readAttempt());
    if (!a?.result) return { kind: "missing" };
  }
  if (!a.coach_report) {
    await ensureCoach(attemptId, studentId);
    const again = await readAttempt();
    if (again.data) a = again.data;
  }
  const test = a.tests as unknown as { title: string; pattern_id: string };
  const pattern = getPattern(test.pattern_id);
  if (!pattern) return { kind: "missing" };
  const result = a.result as MarkingResult;
  const ids = result.questions.map((q) => q.questionId);

  const [{ data: qRows }, { data: chRows }, { data: secRows }, { data: linkRows }] = await Promise.all([
    supabase
      .from("test_questions")
      .select("position, questions(id, stem_en, stem_hi, diagram_path, diagram_path_hi, picture_only, ncert_ref, question_options(label, text_en, text_hi))")
      .eq("test_id", a.test_id)
      .order("position"),
    supabase.from("chapters").select("id, name_en, name_hi"),
    supabase
      .from("question_sections")
      .select("question_id, score, ncert_sections(id, section_no, title_en, chapter_id)")
      .in("question_id", ids),
    supabase
      .from("question_chunks")
      .select("question_id, rank, score, linked_by, ncert_chunks(id, heading, content, chapter_id)")
      .in("question_id", ids),
  ]);

  const linksOf = new Map<string, LinkRow[]>();
  for (const l of (linkRows ?? []) as unknown as LinkRow[]) {
    if (!l.ncert_chunks) continue;
    linksOf.set(l.question_id, [...(linksOf.get(l.question_id) ?? []), l]);
  }

  const chapterNames = new Map(
    (chRows ?? []).map((c) => [c.id as string, ((lang === "hi" && c.name_hi) || c.name_en) as string]),
  );

  // Best-matching NCERT section per question.
  const sectionOf = new Map<string, SectionRef>();
  const bestScore = new Map<string, number>();
  for (const r of (secRows ?? []) as unknown as SecRow[]) {
    const s = r.ncert_sections;
    if (!s) continue;
    const score = r.score ?? 0;
    if ((bestScore.get(r.question_id) ?? -Infinity) >= score) continue;
    bestScore.set(r.question_id, score);
    sectionOf.set(r.question_id, { id: s.id, sectionNo: s.section_no, title: s.title_en, chapterId: s.chapter_id });
  }

  const content = new Map(
    ((qRows ?? []) as unknown as QRow[]).filter((r) => r.questions).map((r) => [r.questions!.id, r.questions!]),
  );
  const coach = (a.coach_report as CoachReport | null) ?? null;
  const mistakeOf = new Map((coach?.diagnoses ?? []).map((m) => [m.questionId, m.type]));
  const questions: ReviewQuestion[] = result.questions.map((qr, i) => {
    const q = content.get(qr.questionId);
    return {
      ...qr,
      n: i + 1,
      stemEn: q?.stem_en ?? "",
      stemHi: q?.stem_hi ?? null,
      diagramUrl: q?.diagram_path ? `/${q.diagram_path.replace(/^\/+/, "")}` : null,
      ...(q?.picture_only ? { pictureOnly: true, diagramUrlHi: q.diagram_path_hi ? `/${q.diagram_path_hi.replace(/^\/+/, "")}` : null } : {}),
      ncertRef: q?.ncert_ref ?? null,
      chapterName: qr.chapterId ? (chapterNames.get(qr.chapterId) ?? null) : null,
      section: sectionOf.get(qr.questionId) ?? null,
      mistake: mistakeOf.get(qr.questionId) ?? null,
      passages: passagesToShow(
        (linksOf.get(qr.questionId) ?? []).map((l) => ({ rank: l.rank, score: l.score, linkedBy: l.linked_by, chunk: l.ncert_chunks! })),
      ).map(({ chunk }) => ({ id: chunk.id, heading: chunk.heading ?? "", content: chunk.content, chapterId: chunk.chapter_id })),
      options: [...(q?.question_options ?? [])]
        .filter((o) => isOptionLabel(o.label))
        .sort((x, y) => x.label.localeCompare(y.label))
        .map((o) => ({ label: o.label as OptionLabel, textEn: o.text_en, textHi: o.text_hi })),
    };
  });

  return {
    kind: "ok",
    data: {
      coach,
      attemptId: a.id,
      testId: a.test_id,
      title: test.title,
      submittedAt: a.submitted_at,
      pattern,
      result,
      chapters: chapterTable(result.byChapter, chapterNames),
      revise: sectionsToRevise(result, sectionOf),
      chapterNames,
      questions,
    },
  };
}

