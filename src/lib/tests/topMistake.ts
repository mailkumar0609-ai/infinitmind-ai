import type { MistakeType } from "@/lib/types";

/** Order of importance for picking the one mistake to work through: a gap in understanding first. */
const ORDER: (MistakeType | null)[] = ["concept-gap", "calculation", "careless", null, "guessing-loss", "time-pressure"];

/** The wrong answer most worth a tutoring session: by mistake type, then one with an NCERT passage, then paper order. */
export function topMistake<T extends { outcome: string; mistake: MistakeType | null; passages: unknown[]; n: number }>(qs: T[]): T | null {
  const wrong = qs.filter((q) => q.outcome === "wrong");
  if (!wrong.length) return null;
  const rank = (q: T) => (ORDER.indexOf(q.mistake) === -1 ? ORDER.length : ORDER.indexOf(q.mistake));
  return [...wrong].sort((a, b) => rank(a) - rank(b) || Number(b.passages.length > 0) - Number(a.passages.length > 0) || a.n - b.n)[0];
}
