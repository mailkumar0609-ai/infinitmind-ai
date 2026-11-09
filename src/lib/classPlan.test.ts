import { describe, expect, it } from "vitest";
import { figureRefs, figuresForPoints, nextClass, pointOf } from "./classPlan";

const q = (stem: string, key: string) => ({ stem, options: { A: key, B: "something else", C: "other", D: "another" }, answer: "A" });

describe("quick questions during class", () => {
  const points = [{ text: "Mitochondria produce energy through respiration inside cells." }, { text: "Chloroplast pigments absorb sunlight during photosynthesis." }];
  it("asks a question after the point it shares the most words with", () => {
    expect(pointOf(q("Which organelle performs photosynthesis using sunlight?", "Chloroplast pigments"), points)).toBe(1);
    expect(pointOf(q("Where does respiration release energy?", "Mitochondria"), points)).toBe(0);
  });
  it("spreads questions evenly when nothing is shared (Hindi)", () => {
    const hi = [{ text: "पहला बिंदु" }, { text: "दूसरा बिंदु" }, { text: "तीसरा बिंदु" }];
    expect([0, 1, 2].map((k) => pointOf(q("प्रश्न", "उत्तर"), hi, k, 3))).toEqual([0, 1, 2]);
  });
});

describe("next class", () => {
  const secs = ["5.10", "5.2", "5.1", "5.2.1", "5.3"].map((no) => ({ id: `s${no}`, section_no: no, title_en: `T${no}` }));
  it("follows the printed order and skips sections without a class", () => {
    expect(nextClass(secs, new Set(["s5.2", "s5.10"]), "s5.1")).toEqual({ id: "s5.2", title: "5.2 T5.2" });
    expect(nextClass(secs, new Set(["s5.10"]), "s5.2")).toEqual({ id: "s5.10", title: "5.10 T5.10" });
    expect(nextClass(secs, new Set(["s5.1"]), "s5.10")).toBeNull();
  });
});

describe("NCERT figures on the board", () => {
  it("finds figure references in NCERT text", () => {
    expect(figureRefs("See Figure 2.1 and (Fig. 2.3); also Fig 2.1 again, Figs. 4.2")).toEqual(["2.1", "2.3", "4.2"]);
    expect(figureRefs("Table 1.1 lists organisms")).toEqual([]);
  });
  it("gives each figure to the first point that cites it, only if the chapter has it", () => {
    const sources = [{ n: 1, text: "Bacteria are shown in Figure 2.1." }, { n: 2, text: "See Fig. 2.9 and Figure 2.1." }];
    const out = figuresForPoints([{ cite: [1] }, { cite: [2] }, { cite: [] }], sources, new Set(["2.1", "2.2"]));
    expect(out).toEqual(["2.1", null, null]);
  });
});
