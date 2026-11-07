import { describe, expect, it } from "vitest";
import { linesForQuestion, markClass, pickTodayClass } from "./classPlan";

const c = (sectionId: string, chapterId: string, asked: number) => ({ sectionId, chapterId, title: sectionId, asked });

describe("classes in the plan", () => {
  it("offers a plan chapter first (fix before learn), most-asked unfinished section, else any", () => {
    const cands = [c("a1", "A", 5), c("a2", "A", 9), c("b1", "B", 20), c("z1", "Z", 50)];
    expect(pickTodayClass(cands, { fix: ["B"], learn: ["A"] }, new Set())?.sectionId).toBe("b1");
    expect(pickTodayClass(cands, { fix: [], learn: ["A"] }, new Set(["a2"]))?.sectionId).toBe("a1");
    expect(pickTodayClass(cands, { fix: [], learn: ["Q"] }, new Set())?.sectionId).toBe("z1");
    expect(pickTodayClass(cands, { fix: [], learn: [] }, new Set(["a1", "a2", "b1", "z1"]))).toBeNull();
  });
  it("finds the lines a question tests and marks by code", () => {
    const lines = [
      { id: "l1", text: "RNA polymerase II transcribes the precursor of mRNA called hnRNA." },
      { id: "l2", text: "RNA polymerase I transcribes ribosomal RNAs 28S 18S." },
      { id: "l3", text: "Plants make food by photosynthesis." },
    ];
    expect(linesForQuestion({ stem: "Which polymerase transcribes hnRNA?", options: { A: "I", B: "polymerase II, precursor of mRNA" }, answer: "B" }, lines)).toEqual(["l1", "l2"]);
    expect(linesForQuestion({ stem: "Which is a plant process?", options: { A: "x" }, answer: "A" }, lines)).toEqual([]);
    expect(markClass(["B", "A", "C"], ["B", "C", null])).toEqual({ correct: 1, total: 3, right: [true, false, false] });
  });
});
