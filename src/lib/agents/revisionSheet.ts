/**
 * Revision sheet (pure, tested): one page per chapter, for the last weeks and before a mock, printable as a PDF.
 *   most asked   the chapter's NCERT lines NEET has asked most (gold/high tier first, then times asked, then most
 *                recent year), at most SHEET.top; each marked if this student already knows it well
 *   your weak    lines in this chapter the student got wrong last time or is forgetting (recall < 80%), worst first
 *   quick recall approved question-and-answer cards for the weak lines, then for the most-asked ones
 * The sheet changes as the student learns: a weak line that is answered right leaves "your weak" by itself.
 */
import { recall, type LineState, type Tier } from "@/lib/lines";
import { cleanLine, figureRefs, usableLine } from "@/lib/ncertLineQuality";

export const SHEET = { top: 12, weak: 8, cards: 8, fade: 0.8 } as const;

export interface SheetLine {
  id: string;
  text: string;
  tier: Tier;
  asked: number;
  lastAsked: number | null;
  seq: number;
  sectionId: string;
}

export interface SheetCard {
  lineId: string;
  prompt: string;
  answer: string;
}

export interface Sheet {
  /** each line carries the NCERT figures it refers to (shown under it) */
  top: (SheetLine & { known: boolean; figures: string[] })[];
  weak: (SheetLine & { recall: number; wrongLast: boolean; figures: string[] })[];
  cards: SheetCard[];
}

const TIER_RANK: Record<Tier, number> = { gold: 0, high: 1, core: 2, rest: 3 };

export function buildSheet(input: { lines: SheetLine[]; states: Map<string, LineState>; cards: SheetCard[]; now: Date; figures?: Set<string> }): Sheet {
  const known = (id: string) => {
    const s = input.states.get(id);
    return !!s && s.reps > 0 && recall(s, input.now) >= SHEET.fade && (s.lastWrongAt === null || (s.lastCorrectAt !== null && s.lastCorrectAt > s.lastWrongAt));
  };
  // only lines that read as a fact on their own: no flattened equations, questions, captions, worked examples,
  // or lines that lean on the one before ("It is …", "So …")
  const figures = input.figures ?? new Set<string>();
  const lines = input.lines.filter((l) => usableLine(l.text, { alone: true, figures })).map((l) => ({ ...l, text: cleanLine(l.text, l.id), figures: figureRefs(l.text).filter((f) => figures.has(f)) }));
  const top = lines
    .filter((l) => l.asked > 0 || l.tier === "gold" || l.tier === "high")
    .sort((a, b) => TIER_RANK[a.tier] - TIER_RANK[b.tier] || b.asked - a.asked || (b.lastAsked ?? 0) - (a.lastAsked ?? 0) || a.sectionId.localeCompare(b.sectionId) || a.seq - b.seq)
    .slice(0, SHEET.top)
    .map((l) => ({ ...l, known: known(l.id) }));
  const weak = lines
    .map((l) => {
      const s = input.states.get(l.id);
      if (!s || s.reps === 0) return null;
      const r = recall(s, input.now);
      const wrongLast = s.lastWrongAt !== null && (s.lastCorrectAt === null || s.lastWrongAt >= s.lastCorrectAt);
      return wrongLast || r < SHEET.fade ? { ...l, recall: Math.round(r * 100) / 100, wrongLast } : null;
    })
    .filter((x): x is NonNullable<typeof x> => x !== null)
    .sort((a, b) => Number(b.wrongLast) - Number(a.wrongLast) || a.recall - b.recall || TIER_RANK[a.tier] - TIER_RANK[b.tier])
    .slice(0, SHEET.weak);
  const order = [...new Set([...weak.map((w) => w.id), ...top.map((t) => t.id)])];
  const cards: SheetCard[] = [];
  for (const id of order) {
    if (cards.length >= SHEET.cards) break;
    const c = input.cards.find((x) => x.lineId === id && !cards.includes(x));
    if (c) cards.push(c);
  }
  return { top, weak, cards };
}
