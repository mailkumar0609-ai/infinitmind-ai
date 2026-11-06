/**
 * Turns a chapter's NCERT lines into readable notes (display only; ids, tiers and marks are untouched).
 *   full view  → paragraphs as in the book, list points as lists, "think" questions as call-outs
 *   key notes  → per section, the lines most worth knowing for NEET: gold / high-probability lines and every line
 *                NEET has asked, as clean bullets (no reader questions, no contents lines)
 * Text is cleaned with src/lib/ncertClean.ts.
 */
import { cleanLine, lineKind, removeFurniture, stripContents, unspace, type CleanContext, type LineKind } from "@/lib/ncertClean";
import type { ReadingSection } from "@/lib/lines/server";
import { placeEquations, type EqInfo } from "@/lib/ncertEquations";
import type { LineStatus } from "@/lib/lines";

export interface NoteLine {
  id: string;
  /** NCERT figures this line points to, shown after its paragraph (first mention in the chapter only). */
  figs?: string[];
  text: string;
  kind: LineKind;
  tier: string;
  asked: number;
  status: LineStatus;
}
export interface NoteBlock {
  kind: "para" | "list" | "question";
  lines: NoteLine[];
}
export interface NoteSection {
  id: string;
  number: string;
  title: string;
  blocks: NoteBlock[];
  key: NoteLine[];
  asked: number;
  /** Figures first mentioned in this section, in order. */
  figs: string[];
}

/** "5.1.1 Structure of Polynucleotide Chain" → { number: "5.1.1", title: "Structure of …" } */
export function splitHeading(h: string): { number: string; title: string } {
  const m = h.match(/^(\d+(?:\.\d+)*)\s+(.*)$/);
  return m ? { number: m[1], title: m[2] } : { number: "", title: h };
}

export const isKey = (l: { tier: string; asked: number; kind: LineKind; text: string }) =>
  (l.tier === "gold" || l.tier === "high" || l.asked > 0) && (l.kind === "text" || l.kind === "list") && !/:\s*$/.test(l.text); // a lead-in ("…as follows:") is not a point

/** `furniture`: this chapter's figure captions and labels from the PDF (data/processed/ncert_furniture.json). */
/** Figure numbers a line mentions: "Figure 5.3", "Fig. 12.4 a", "(Figure 4.2b)". */
export function figureRefs(text: string): string[] {
  return [...text.matchAll(/Fig(?:ure|s?\.)\s*(\d+\.\d+)\s?([a-h])?\b/g)].map((m) => m[1] + (m[2] ?? ""));
}

export function buildNotes(
  sections: ReadingSection[],
  ctx: CleanContext,
  furniture: string[] = [],
  equations?: { chapter: string; eqs: Record<string, EqInfo> },
  figures: Set<string> = new Set(),
): NoteSection[] {
  const shown = new Set<string>();
  const headings = sections.map((s) => s.heading);
  // The chapter's own words, for re-joining letter-spaced words.
  const vocab = new Set(sections.flatMap((s) => s.lines.flatMap((l) => l.text.toLowerCase().match(/[a-z]{2,}/g) ?? [])));
  return sections.map((s, si) => {
    const lines: (NoteLine & { chunkId: string })[] = s.lines
      .map((l, i) => {
        let raw = l.text;
        if (si === 0 && i === 0) raw = stripContents(raw, headings);
        const text = unspace(cleanLine(removeFurniture(placeEquations(raw, equations?.eqs, equations?.chapter), furniture), ctx), vocab);
        // figures: from the raw line (captions are removed from the text but still say which figure sits here)
        const figs = [...new Set(figureRefs(raw).flatMap((f) => (figures.has(f) ? [f] : figures.has(f.replace(/[a-h]$/, "")) ? [f.replace(/[a-h]$/, "")] : [])))].filter((f) => !shown.has(f));
        figs.forEach((f) => shown.add(f));
        return { id: l.id, chunkId: l.chunkId ?? s.sectionId, text, kind: lineKind(text), tier: l.tier, asked: l.asked, status: l.status, figs };
      })
      .filter((l) => l.text.length > 0 && l.kind !== "toc");
    const blocks: NoteBlock[] = [];
    let chunk = "";
    for (const l of lines) {
      const kind: NoteBlock["kind"] = l.kind === "list" ? "list" : l.kind === "question" ? "question" : "para";
      const last = blocks.at(-1);
      const sameChunk = l.chunkId === chunk;
      // A list continues through text lines of the same paragraph that follow a list point (its explanation).
      if (last && sameChunk && (last.kind === kind || (last.kind === "list" && kind === "para"))) last.lines.push(l);
      else blocks.push({ kind, lines: [l] });
      chunk = l.chunkId;
    }
    const { number, title } = splitHeading(s.heading);
    return { id: s.sectionId, number, title, blocks, key: lines.filter(isKey), asked: lines.filter((l) => l.asked > 0).length, figs: lines.flatMap((l) => l.figs ?? []) };
  });
}
