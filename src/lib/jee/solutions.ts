import "server-only";
import raw from "../../../data/processed/jee_solutions.json";

/**
 * Worked solutions of official JEE questions (original text, maths between $ signs). `answer` is the official key it
 * ends in; src/content/jee/verify.test.ts fails when a key changes or a solution ends elsewhere.
 */
const BY_ID = new Map(raw.map((s) => [s.id, s]));
export const jeeSolution = (questionId: string) => BY_ID.get(questionId) ?? null;
export const JEE_SOLVED_IDS: readonly string[] = raw.map((s) => s.id);
