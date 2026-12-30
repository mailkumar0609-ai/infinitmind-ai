/** NCERT text display helpers for the copyright switch in src/config/content.ts. Pure functions. */
import { NCERT_BOOK_CODES, NCERT_EXTRACT_WORDS, NCERT_PART1_CHAPTERS, NCERT_PDF_BASE, type NcertTextMode } from "@/config/content";

/** The line as shown: whole in full mode, at most NCERT_EXTRACT_WORDS words (ending in "…") in extract mode. */
export function ncertExcerpt(text: string, mode: NcertTextMode, maxWords = NCERT_EXTRACT_WORDS): string {
  if (mode === "full") return text;
  const words = text.trim().split(/\s+/);
  return words.length <= maxWords ? text.trim() : `${words.slice(0, maxWords).join(" ")} …`;
}

/** For search results: in extract mode, a window of maxWords words around the first word that matches the query. */
export function ncertExcerptAround(text: string, query: string, mode: NcertTextMode, maxWords = NCERT_EXTRACT_WORDS): string {
  if (mode === "full") return text;
  const words = text.trim().split(/\s+/);
  if (words.length <= maxWords) return text.trim();
  const terms = query.toLowerCase().split(/\s+/).filter((w) => w.length > 2);
  const hit = Math.max(0, words.findIndex((w) => terms.some((q) => w.toLowerCase().includes(q))));
  const start = Math.min(Math.max(0, hit - Math.floor(maxWords / 3)), words.length - maxWords);
  return `${start > 0 ? "… " : ""}${words.slice(start, start + maxWords).join(" ")}${start + maxWords < words.length ? " …" : ""}`;
}

/**
 * The official NCERT PDF of a textbook chapter (bio11-ch05 → kebo105.pdf; mat12-ch07 → lemh201.pdf; phy11-ch08 → keph201.pdf, part 2).
 * Null for sections that are not textbook chapters (NCERT Exemplar, lab notes: "-x" ids).
 */
export function ncertPdfUrl(chapterId: string): string | null {
  const m = /^((?:bio|phy|che|mat)1[12])-ch(\d{2})$/.exec(chapterId);
  if (!m) return null;
  const code = NCERT_BOOK_CODES[m[1]];
  const no = Number(m[2]);
  const part1 = NCERT_PART1_CHAPTERS[m[1]];
  const [part, n] = part1 !== undefined && no > part1 ? [2, no - part1] : [1, no];
  return `${NCERT_PDF_BASE}${code}${part}${String(n).padStart(2, "0")}.pdf`;
}
