import { z } from "zod";
import type { AgentTool } from "./agentLoop";
import { closeTo, evaluate } from "./safeMath";

/**
 * The tools the study agent may use. Each one wraps existing app code through `StudyToolDeps`, so the agent can only
 * do what the app already allows a student to do: read the student's own progress and build a practice test.
 * It cannot approve questions, read answer keys, change marks or see other students.
 */

export interface WeakTopic {
  chapterId: string;
  name: string;
  /** 0–1 */
  accuracy: number;
  seen: number;
}

export type BuildResult = { ok: true; testId: string; questions: number } | { ok: false; reason: string };

export interface CatalogueChapter {
  chapterId: string;
  /** English name, for matching what the student typed */
  nameEn: string;
  /** name in the student's language, for the reply */
  name: string;
  subject: string;
  /** approved questions available for a test */
  available: number;
}

/** Chapters whose name or id contains the words the student used (3+ letters), best first, at most 5, only ones with questions. */
export function matchChapters(query: string, catalogue: CatalogueChapter[]): CatalogueChapter[] {
  const words = [...new Set((query.toLowerCase().match(/[a-z]{3,}/g) ?? []).filter((w) => !["and", "the", "chapter", "test", "questions", "weak"].includes(w)))];
  if (words.length === 0) return [];
  return catalogue
    .filter((c) => c.available > 0)
    .map((c) => {
      const hay = `${c.nameEn} ${c.chapterId.replace(/-/g, " ")}`.toLowerCase();
      return { c, hits: words.filter((w) => hay.includes(w.length > 5 ? w.slice(0, -1) : w)).length };
    })
    .filter((x) => x.hits > 0)
    .sort((a, b) => b.hits - a.hits || b.c.available - a.c.available)
    .slice(0, 5)
    .map((x) => x.c);
}

export interface StudyToolDeps {
  weakTopics(): Promise<WeakTopic[]>;
  /** The whole chapter catalogue (the tool matches the student's words against it). */
  chapters(): Promise<CatalogueChapter[]>;
  dueRevision(): Promise<{ due: number; nextDue: string | null }>;
  examInfo(): Promise<{ year: number; daysLeft: number; dateIsEstimate: boolean }>;
  buildTest(chapterIds: string[], count: number): Promise<BuildResult>;
}

/** Test sizes the builder accepts (same list as CHAPTER_TEST_SIZES). */
export const TEST_SIZES = [10, 15, 20, 30, 45] as const;

const json = (v: unknown) => JSON.stringify(v);
const parse = <T extends z.ZodTypeAny>(schema: T, input: unknown): z.infer<T> => {
  const r = schema.safeParse(input);
  if (!r.success) throw new Error(r.error.issues.map((i) => `${i.path.join(".") || "input"}: ${i.message}`).join("; "));
  return r.data;
};

export function createStudyTools(deps: StudyToolDeps): AgentTool[] {
  // Chapters the model may build a test from: only ones a tool showed it in this run.
  const knownChapters = new Set<string>();

  return [
    {
      def: {
        name: "get_weak_topics",
        description: "The student's weakest chapters so far, lowest accuracy first, with how many questions they have seen in each.",
        inputSchema: { type: "object", properties: {}, additionalProperties: false },
      },
      async run() {
        const weak = await deps.weakTopics();
        for (const w of weak) knownChapters.add(w.chapterId);
        return json({ weakChapters: weak.map((w) => ({ chapterId: w.chapterId, name: w.name, accuracyPercent: Math.round(w.accuracy * 100), questionsSeen: w.seen })) });
      },
    },
    {
      def: {
        name: "find_chapters",
        description:
          "Find chapters by topic words the student used (for example 'optics', 'thermodynamics', 'genetics'). Use this whenever the student names a topic, " +
          "then build the test from these chapter ids. Returns at most 5 chapters with how many questions each has.",
        inputSchema: { type: "object", properties: { topic: { type: "string", maxLength: 80, description: "Topic words in English" } }, required: ["topic"], additionalProperties: false },
      },
      async run(input) {
        const { topic } = parse(z.object({ topic: z.string().min(3).max(80) }).strict(), input);
        const found = matchChapters(topic, await deps.chapters());
        for (const c of found) knownChapters.add(c.chapterId);
        return json({ chapters: found.map((c) => ({ chapterId: c.chapterId, name: c.name, subject: c.subject, questions: c.available })) });
      },
    },
    {
      def: {
        name: "get_revision_due",
        description: "How many of the student's past mistakes are due for revision today, and when the next one is due.",
        inputSchema: { type: "object", properties: {}, additionalProperties: false },
      },
      async run() {
        return json(await deps.dueRevision());
      },
    },
    {
      def: {
        name: "get_exam_info",
        description: "The NEET exam year and the days left. The date is an estimate until NTA announces it.",
        inputSchema: { type: "object", properties: {}, additionalProperties: false },
      },
      async run() {
        return json(await deps.examInfo());
      },
    },
    {
      def: {
        name: "build_practice_test",
        description:
          "Build a practice test from chapter ids returned by find_chapters or get_weak_topics. Allowed sizes: 10, 15, 20, 30 or 45 questions. " +
          "Returns the id of the new test. The student starts it from the app.",
        inputSchema: {
          type: "object",
          properties: {
            chapterIds: { type: "array", items: { type: "string" }, minItems: 1, maxItems: 5, description: "Chapter ids from find_chapters or get_weak_topics." },
            count: { type: "integer", enum: [...TEST_SIZES] },
          },
          required: ["chapterIds", "count"],
          additionalProperties: false,
        },
      },
      async run(input) {
        const { chapterIds, count } = parse(
          z.object({ chapterIds: z.array(z.string().regex(/^[a-z0-9-]{1,40}$/)).min(1).max(5), count: z.number().int() }).strict(),
          input,
        );
        if (!(TEST_SIZES as readonly number[]).includes(count)) throw new Error(`count must be one of ${TEST_SIZES.join(", ")}`);
        const unknown = chapterIds.filter((id) => !knownChapters.has(id));
        if (unknown.length) throw new Error(`Unknown chapter id(s): ${unknown.join(", ")}. Call find_chapters (for a topic the student named) or get_weak_topics first and use ids from it.`);
        const out = await deps.buildTest([...new Set(chapterIds)], count);
        return json(out);
      },
    },
    {
      def: {
        name: "check_arithmetic",
        description:
          "Calculate an expression exactly. Supports + - * / ^, brackets, pi, e, sqrt, abs, exp, ln, log10, sin, cos, tan (radians; deg(x) converts degrees), and 3e8 style numbers. " +
          "Optionally pass `expected` to see whether your answer matches the calculation within 1%. Use it for every numerical answer before you state it.",
        inputSchema: {
          type: "object",
          properties: { expression: { type: "string", maxLength: 200 }, expected: { type: "number" } },
          required: ["expression"],
          additionalProperties: false,
        },
      },
      async run(input) {
        const { expression, expected } = parse(z.object({ expression: z.string().min(1), expected: z.number().optional() }).strict(), input);
        const value = evaluate(expression);
        return json(expected === undefined ? { value } : { value, expected, matches: closeTo(value, expected) });
      },
    },
  ];
}
