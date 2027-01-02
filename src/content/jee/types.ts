/**
 * JEE chapter notes and practice, written for this app (original text and questions, no coaching material).
 * Text may hold **bold** and maths between $ signs (KaTeX; chemistry with \ce{...}).
 * Every practice key is recomputed by separate code in verify.test.ts: a question without a check fails the tests.
 */
export interface Practice {
  id: string;
  level: "main" | "advanced";
  /** one = single correct, multi = one or more correct, num = number */
  kind: "one" | "multi" | "num";
  q: string;
  options?: [string, string, string, string];
  /** "B", "A,C", or the accepted range for a number */
  key: string | [number, number];
  sol: string;
}
export interface JeeNote {
  chapterId: string;
  /** What the exam really asks from this chapter, seen in the 2024 to 2026 papers. */
  asks: string;
  ideas: { h: string; p: string[] }[];
  /** "When you see …" → "do this" */
  spot: [string, string][];
  traps: string[];
  practice: Practice[];
}
export const r = String.raw;
