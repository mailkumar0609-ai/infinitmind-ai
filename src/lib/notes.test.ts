import { describe, expect, it } from "vitest";
import { buildNotes, figureRefs, removeFigureLabels, splitHeading } from "./notes";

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

describe("figures", () => {
  it("reads figure numbers from a line", () => {
    expect(figureRefs("as shown (Figure 5.3) and Fig. 12.4 a; Figure 4.2b, see Table 5.1 and Table 3.6(a)")).toEqual(["5.3", "12.4a", "4.2b", "t5.1", "t3.6a"]);
  });
  it("places each available figure once, at its first mention", () => {
    const [s1, s2] = buildNotes(
      [
        { sectionId: "a", heading: "1.1 A", lines: [L("x", "p1", "See the free Figure 5.1 A Polynucleotide chain phosphate end (Figure 5.1)."), L("y", "p1", "Also Figure 9.9 which has no picture.")] },
        { sectionId: "b", heading: "1.2 B", lines: [L("z", "p1", "Again (Figure 5.1) and Figure 5.4 a.")] },
      ],
      ctx,
      [],
      undefined,
      new Set(["5.1", "5.4a"]),
    );
    expect(s1.figs).toEqual(["5.1"]);
    expect(s2.figs).toEqual(["5.4a"]);
  });
});

describe("figure labels", () => {
  const labels = (f: string) => ({ "7.1": ["Hind limb", "Fore limb", "Eye", "103"] })[f];
  it("removes a figure's labels only from the line that held its caption", () => {
    const raw = "On either side of eyes Hind limb a membranous tympanum (ear) receives sound Figure 7.1 External features of frog signals.";
    const cleaned = "On either side of eyes Hind limb a membranous tympanum (ear) receives sound signals.";
    expect(removeFigureLabels(cleaned, raw, labels)).toBe("On either side of eyes a membranous tympanum (ear) receives sound signals.");
    expect(removeFigureLabels("The Hind limb is longer.", "The Hind limb is longer (Figure 7.1).", labels)).toBe("The Hind limb is longer.");
  });
});
