import { describe, expect, it } from "vitest";
import { layerReady, parseVariants, sectionMisconceptions } from "./teachingLayer";
import type { LessonSource } from "./lesson";

const sources: LessonSource[] = [{ n: 1, kind: "ncert", ref: "c1", heading: null, text: "RNA polymerase II transcribes hnRNA." }];
const long = (s: string) => `${s} ${"word ".repeat(22).trim()}`;

describe("teaching layer", () => {
  it("keeps one analogy and one steps variant per point, with valid citations", () => {
    const raw = JSON.stringify({
      v: [
        { point: 1, style: "analogy", text: long("Think of it like a train [1]"), cite: [] },
        { point: 1, style: "analogy", text: long("duplicate"), cite: [1] },
        { point: 1, style: "steps", text: long("1. Find the gene"), cite: [1] },
        { point: 2, style: "steps", text: long("no source here"), cite: [9] },
        { point: 3, style: "poem", text: long("x"), cite: [1] },
        { point: 2, style: "analogy", text: "too short [1]", cite: [1] },
      ],
    });
    const v = parseVariants(raw, 2, sources);
    expect(v.map((x) => `${x.point}${x.style}`)).toEqual(["1analogy", "1steps"]);
    expect(v[0].cite).toEqual([1]);
  });
  it("keeps think-first questions (question || answer) and memory tricks, drops malformed ones", () => {
    const raw = JSON.stringify({
      v: [
        { point: 1, style: "ask", text: "Which enzyme transcribes hnRNA in eukaryotes, do you remember? || RNA polymerase II does it [1]", cite: [1] },
        { point: 2, style: "ask", text: "no separator here so it is dropped, is it not clear? RNA polymerase II [1]", cite: [1] },
        { point: 1, style: "memory", text: "Remember: polymerase two, hnRNA too, two goes with two [1]", cite: [1] },
        { point: 2, style: "memory", text: "too short [1]", cite: [1] },
      ],
    });
    const v = parseVariants(raw, 2, sources);
    expect(v.map((x) => `${x.point}${x.style}`)).toEqual(["1ask", "1memory"]);
    expect(v[0].text).toContain(" || ");
  });
  it("is ready when half the points keep a variant, and picks the section's misconceptions", () => {
    expect(layerReady([{ point: 1, style: "steps", text: "", cite: [1] }], 2)).toBe(true);
    expect(layerReady([{ point: 1, style: "steps", text: "", cite: [1] }], 3)).toBe(false);
    const g = (name: string, refs: string[]) => ({ name, fix: "f", refs });
    expect(sectionMisconceptions([g("a", ["q1:B"]), g("b", ["q9:C"]), g("c", ["q2:A", "q3:D"])], new Set(["q2", "q1"])).map((x) => x.name)).toEqual(["a", "c"]);
  });
});
