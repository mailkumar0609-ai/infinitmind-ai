import { describe, expect, it } from "vitest";
import { pointOf } from "./classPlan";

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
