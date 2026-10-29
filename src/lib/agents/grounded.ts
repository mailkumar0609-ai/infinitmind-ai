/**
 * Shared rules for answers grounded in NCERT text (doubt tutor, explanations). The model sees numbered sources and
 * must cite them as [1], [2]…; code then checks the reply: unknown citation numbers are removed, and a reply with no
 * valid citation counts as "not found", never as an answer. Pure functions (no I/O) so every rule is unit-tested.
 */
import type { Lang } from "@/lib/i18n";

export interface Source {
  /** 1-based number the model cites as [n]. */
  n: number;
  chunkId: string;
  chapterId: string;
  heading: string | null;
  text: string;
}

export const NOT_IN_SOURCES = "NOT_IN_SOURCES";
export const OFF_TOPIC = "OFF_TOPIC";
/** Characters of each source shown to the model (a passage averages ~850). */
export const SOURCE_CHARS = 1500;

export type Grounded =
  | { kind: "answer"; text: string; cited: number[] }
  | { kind: "not_found" }
  | { kind: "off_topic" };

export function numberSources(rows: Omit<Source, "n">[], max: number): Source[] {
  const seen = new Set<string>();
  const out: Source[] = [];
  for (const r of rows) {
    if (seen.has(r.chunkId) || !r.text.trim()) continue;
    seen.add(r.chunkId);
    out.push({ ...r, n: out.length + 1 });
    if (out.length === max) break;
  }
  return out;
}

export function sourcesBlock(sources: Source[]): string {
  return sources
    .map((s) => `[${s.n}]${s.heading ? ` (${s.heading.trim()})` : ""} ${s.text.replace(/\s+/g, " ").trim().slice(0, SOURCE_CHARS)}`)
    .join("\n\n");
}

export const languageRule = (lang: Lang) =>
  lang === "hi"
    ? "Write in simple Hindi (Devanagari script). Keep scientific terms, symbols and formulas in English, e.g. 'प्रकाश-संश्लेषण (photosynthesis)'."
    : "Write in simple English.";

/** Checks a model reply against the sources it was given. */
export function parseGrounded(reply: string, sources: Source[]): Grounded {
  const text = reply.trim();
  const head = text.slice(0, 40).toUpperCase();
  if (head.startsWith(OFF_TOPIC)) return { kind: "off_topic" };
  if (head.startsWith(NOT_IN_SOURCES) || text === "") return { kind: "not_found" };
  const valid = new Set(sources.map((s) => s.n));
  const cited = new Set<number>();
  const cleaned = text
    .replace(/\[(\d{1,2})\]/g, (m, d: string) => {
      const n = Number(d);
      if (!valid.has(n)) return "";
      cited.add(n);
      return m;
    })
    .replace(new RegExp(`\\b(${NOT_IN_SOURCES}|${OFF_TOPIC})\\b`, "g"), "")
    .replace(/[ \t]+([.,;:])/g, "$1")
    .replace(/[ \t]{2,}/g, " ")
    .trim();
  if (cited.size === 0 || cleaned.length < 10) return { kind: "not_found" };
  return { kind: "answer", text: cleaned, cited: [...cited].sort((a, b) => a - b) };
}

/** Splits an answer into text runs and citation numbers, for rendering citations as links. */
export function citationParts(text: string): (string | number)[] {
  const out: (string | number)[] = [];
  let last = 0;
  for (const m of text.matchAll(/\[(\d{1,2})\]/g)) {
    if (m.index! > last) out.push(text.slice(last, m.index));
    out.push(Number(m[1]));
    last = m.index! + m[0].length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}
