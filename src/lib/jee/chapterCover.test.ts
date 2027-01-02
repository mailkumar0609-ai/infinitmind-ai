import { expect, it } from "vitest";
import advanced from "../../../data/processed/jee_advanced_questions.json";
import main from "../../../data/processed/jee_main_questions.json";
import { CHAPTER_COVER, COVER_STEPS } from "./chapterCover";

type Row = { p: string; s: string; c: string | null };
function cover(rows: Row[], from: number, years: number[]) {
  const q = rows.filter((x) => x.c?.includes("-ch")).map((x) => ({ s: x.s, c: x.c!, y: Number(x.p.slice(0, 4)) }));
  return Object.fromEntries(
    ["mathematics", "physics", "chemistry"].map((s) => [
      s,
      COVER_STEPS.map((k) => {
        let hit = 0;
        let all = 0;
        for (const y of years) {
          const n = new Map<string, number>();
          for (const x of q) if (x.s === s && x.y >= from && x.y < y) n.set(x.c, (n.get(x.c) ?? 0) + 1);
          const top = new Set([...n].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, k).map((x) => x[0]));
          for (const x of q) if (x.s === s && x.y === y) { all++; if (top.has(x.c)) hit++; }
        }
        return Math.round((100 * hit) / all);
      }),
    ]),
  );
}
it("the shown shares are what the official papers give", () => {
  expect(CHAPTER_COVER.advanced).toEqual(cover(advanced as Row[], 2013, [2020, 2021, 2022, 2023, 2024, 2025, 2026]));
  expect(CHAPTER_COVER.main).toEqual(cover(main as Row[], 2024, [2026]));
});
