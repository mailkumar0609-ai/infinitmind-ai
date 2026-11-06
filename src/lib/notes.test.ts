import { describe, expect, it } from "vitest";
import { buildNotes, splitHeading } from "./notes";

const ctx = { subject: "biology" as const, chapterTitles: ["Molecular Basis of Inheritance"] };
const L = (id: string, chunkId: string, text: string, tier = "rest", asked = 0) => ({ id, chunkId, text, tier: tier as never, asked, status: "unseen" as never });

describe("notes", () => {
  it("splits section numbers from titles", () => {
    expect(splitHeading("5.1.1 Structure of Polynucleotide Chain")).toEqual({ number: "5.1.1", title: "Structure of Polynucleotide Chain" });
    expect(splitHeading("Summary")).toEqual({ number: "", title: "Summary" });
  });

  it("keeps paragraphs, groups list points, separates reader questions, picks key points", () => {
    const [s] = buildNotes(
      [
        {
          sectionId: "s1",
          heading: "5.1.1 Structure",
          lines: [
            L("a", "p1", "There are two types of nitrogenous bases.", "gold", 2),
            L("b", "p1", "Cytosine is common for both DNA and RNA.", "high"),
            L("b2", "p1", "The salient features are as follows:", "high"),
            L("c", "p2", "(i) It is made of two chains.", "core"),
            L("d", "p2", "(ii) The two chains have anti-parallel polarity.", "high", 1),
            L("e", "p2", "Can you find out why the distance remains constant?", "high", 1),
            L("f", "p3", "The DNA Reprint 2026-27 BIOLOGY is long."),
          ],
        },
      ],
      ctx,
    );
    expect(s.number).toBe("5.1.1");
    expect(s.blocks.map((b) => [b.kind, b.lines.length])).toEqual([
      ["para", 3],
      ["list", 2],
      ["question", 1],
      ["para", 1],
    ]);
    expect(s.blocks[3].lines[0].text).toBe("The DNA is long.");
    expect(s.key.map((k) => k.id)).toEqual(["a", "b", "d"]);
    expect(s.asked).toBe(3);
  });
});
