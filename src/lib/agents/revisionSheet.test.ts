import { describe, expect, it } from "vitest";
import { buildSheet, type SheetLine } from "./revisionSheet";
import type { LineState } from "@/lib/lines";

const now = new Date("2026-11-07T06:00:00Z");
const ago = (d: number) => new Date(now.getTime() - d * 86_400_000).toISOString();
const line = (id: string, tier: SheetLine["tier"], asked: number, lastAsked: number | null = null): SheetLine => ({ id, text: `text ${id}`, tier, asked, lastAsked, seq: 1, sectionId: "s1" });
const st = (o: Partial<LineState>): LineState => ({ correctCount: 1, wrongCount: 0, lastCorrectAt: ago(1), lastWrongAt: null, masteredAt: null, stabilityDays: 30, lastReviewAt: ago(1), reps: 1, lapses: 0, ...o }) as LineState;

describe("revision sheet", () => {
  const lines = [line("g1", "gold", 5, 2024), line("g2", "gold", 9, 2025), line("h1", "high", 3), line("c1", "core", 0), line("c2", "core", 2, 2019), line("r1", "rest", 0)];
  it("most-asked: gold first, then times asked; unasked core/rest lines are left out; known ones marked", () => {
    const s = buildSheet({ lines, states: new Map([["g2", st({})]]), cards: [], now });
    expect(s.top.map((x) => x.id)).toEqual(["g2", "g1", "h1", "c2"]);
    expect(s.top[0].known).toBe(true);
    expect(s.top[1].known).toBe(false);
  });
  it("your weak: wrong last time first, then the most forgotten; a line answered right recently is not weak", () => {
    const states = new Map<string, LineState>([
      ["g1", st({ lastWrongAt: ago(1), lastCorrectAt: ago(5) })],
      ["h1", st({ stabilityDays: 2, lastReviewAt: ago(10), lastCorrectAt: ago(10) })], // recall 0.9^5 ≈ 0.59
      ["c2", st({})],
    ]);
    const s = buildSheet({ lines, states, cards: [], now });
    expect(s.weak.map((x) => [x.id, x.wrongLast])).toEqual([["g1", true], ["h1", false]]);
  });
  it("quick-recall cards: weak lines first, at most one per line", () => {
    const states = new Map<string, LineState>([["h1", st({ lastWrongAt: ago(1), lastCorrectAt: null })]]);
    const cards = [{ lineId: "g2", prompt: "pg", answer: "a" }, { lineId: "h1", prompt: "ph", answer: "b" }, { lineId: "h1", prompt: "ph2", answer: "c" }];
    expect(buildSheet({ lines, states, cards, now }).cards.map((c) => c.prompt)).toEqual(["ph", "pg"]);
  });
});
