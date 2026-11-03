import "server-only";
import { examDate, examYearFor } from "@/config/tracks";
import { getLLM, llmConfigured } from "@/lib/llm";
import { daysLeft } from "@/lib/plans";
import { getPracticeState } from "@/lib/practiceServer";
import { createBuiltTest } from "@/lib/tests/builder";
import { runAgent, type AgentRun } from "@/lib/agents/agentLoop";
import { createStudyTools } from "@/lib/agents/studyTools";
import type { Lang } from "@/lib/i18n";
import type { StudyStage } from "@/config/tracks";

const SYSTEM = `You are the study coach inside a NEET UG preparation app. Use the tools to look at the student's own progress, then act.
Rules: never invent marks, ranks or question content. Use build_practice_test only with chapter ids from get_weak_topics.
Check every numerical answer with check_arithmetic before you state it. Say "high-probability topics", never "questions that will come".
Answer in the student's language in at most 5 short sentences, and say what you did.`;

export interface CoachInput {
  studentId: string;
  task: string;
  lang: Lang;
  stage: StudyStage;
  targetYear: number | null;
}

/** Not exposed in the UI yet. Returns null when no model is configured, so nothing changes for students today. */
export async function runStudyCoach(input: CoachInput): Promise<AgentRun | null> {
  if (!llmConfigured()) return null;
  const now = new Date();
  const tools = createStudyTools({
    weakTopics: async () => (await getPracticeState(input.studentId, input.lang, now)).weak.slice(0, 8),
    dueRevision: async () => {
      const s = await getPracticeState(input.studentId, input.lang, now);
      return { due: s.due.length, nextDue: s.nextDue };
    },
    examInfo: async () => {
      const year = examYearFor(input.stage, input.targetYear, now);
      return { year, daysLeft: daysLeft(examDate(year), now), dateIsEstimate: true };
    },
    buildTest: async (chapterIds, count) => {
      const out = await createBuiltTest(input.studentId, { kind: "chapter", chapterIds, count }, input.lang);
      return out.ok ? { ok: true, testId: out.testId, questions: count - out.shortBy } : { ok: false, reason: out.error };
    },
  });
  return runAgent({ llm: getLLM(), system: SYSTEM, task: input.task.slice(0, 800), tools });
}
