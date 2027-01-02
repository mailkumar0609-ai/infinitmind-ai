/** Finds JEE questions by words (pure). The text was read by a machine from the official pictures, so it is only used for finding, never shown. */
export interface Searchable { id: string; text: string }
const fold = (s: string) => s.toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "");

/** At most 5 words of two letters or more, without the little words. */
export const searchWords = (q: string): string[] =>
  [...new Set(fold(q).match(/[\p{L}\p{N}]{2,}/gu) ?? [])].filter((w) => !["the", "of", "in", "is", "and", "an", "to", "on", "for", "find", "value"].includes(w)).slice(0, 5);

/** Same word with one wrong, missing or extra letter: the machine that read the pictures makes such mistakes. */
export function oneLetterOff(a: string, b: string): boolean {
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  let j = 0;
  while (j < Math.min(a.length, b.length) - i && a[a.length - 1 - j] === b[b.length - 1 - j]) j++;
  return Math.max(a.length, b.length) - i - j <= 1;
}

/**
 * Every word must be there (a word's beginning is enough: "capacit" finds capacitor). Newest first. When few are found, questions
 * where a long word has one wrong letter follow after the exact ones.
 */
export function findQuestions<T extends Searchable>(rows: T[], q: string, limit: number): { hits: T[]; total: number } {
  const words = searchWords(q);
  if (!words.length) return { hits: [], total: 0 };
  const newest = (a: T, b: T) => b.id.localeCompare(a.id);
  const res = words.map((w) => new RegExp(`(?<![\\p{L}\\p{N}])${w}`, "u"));
  const folded = rows.map((r) => ({ r, t: fold(r.text) }));
  const hits = folded.filter(({ t }) => res.every((x) => x.test(t))).map(({ r }) => r).sort(newest);
  if (hits.length < limit && words.some((w) => w.length >= 6)) {
    const seen = new Set(hits.map((h) => h.id));
    const near = folded.filter(({ r, t }) => {
      if (seen.has(r.id)) return false;
      const tokens = t.match(/[\p{L}\p{N}]{5,}/gu) ?? [];
      return words.every((w, n) => res[n].test(t) || (w.length >= 6 && tokens.some((k) => oneLetterOff(w, k) || oneLetterOff(w, k.slice(0, w.length)))));
    });
    hits.push(...near.map(({ r }) => r).sort(newest));
  }
  return { hits: hits.slice(0, limit), total: hits.length };
}
