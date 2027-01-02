/** Finds JEE questions by words (pure). The text was read by a machine from the official pictures, so it is only used for finding, never shown. */
export interface Searchable { id: string; text: string }
const fold = (s: string) => s.toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "");

/** At most 5 words of two letters or more, without the little words. */
export const searchWords = (q: string): string[] =>
  [...new Set(fold(q).match(/[\p{L}\p{N}]{2,}/gu) ?? [])].filter((w) => !["the", "of", "in", "is", "and", "an", "to", "on", "for", "find", "value"].includes(w)).slice(0, 5);

/** Every word must be there (a word's beginning is enough: "capacit" finds capacitor). Newest first. */
export function findQuestions<T extends Searchable>(rows: T[], q: string, limit: number): { hits: T[]; total: number } {
  const words = searchWords(q);
  if (!words.length) return { hits: [], total: 0 };
  const res = words.map((w) => new RegExp(`(?<![\\p{L}\\p{N}])${w}`, "u"));
  const hits = rows.filter((r) => { const t = fold(r.text); return res.every((x) => x.test(t)); }).sort((a, b) => b.id.localeCompare(a.id));
  return { hits: hits.slice(0, limit), total: hits.length };
}
