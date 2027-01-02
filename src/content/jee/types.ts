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

/** Short ways to write the chapter files. Ideas: [heading, ...points]. */
export const num = (id: string, level: Practice["level"], q: string, key: number | [number, number], sol: string): Practice => ({ id, level, kind: "num", q, key: typeof key === "number" ? [key, key] : key, sol });
export const one = (id: string, level: Practice["level"], q: string, options: Practice["options"], key: string, sol: string): Practice => ({ id, level, kind: "one", q, options, key, sol });
export const multi = (id: string, level: Practice["level"], q: string, options: Practice["options"], key: string, sol: string): Practice => ({ id, level, kind: "multi", q, options, key, sol });
export const note = (chapterId: string, asks: string, ideas: string[][], spot: [string, string][], traps: string[], practice: Practice[]): JeeNote => ({
  chapterId,
  asks,
  ideas: ideas.map(([h, ...p]) => ({ h, p })),
  spot,
  traps,
  practice,
});
