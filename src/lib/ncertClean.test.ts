import { describe, expect, it } from "vitest";
import { cleanLine, lineKind, stripContents, type CleanContext } from "./ncertClean";

const bio: CleanContext = {
  subject: "biology",
  chapterTitles: ["Biological Classification", "Plant Kingdom", "Molecular Basis of Inheritance", "Human Reproduction", "Morphology of Flowering Plants", "Structural Organisation in Animals", "Chemical Coordination and Integration"],
};
const phy: CleanContext = { subject: "physics", chapterTitles: ["Oscillations", "Kinetic Theory"] };
const che: CleanContext = { subject: "chemistry", chapterTitles: ["Equilibrium"] };

describe("cleanLine (real NCERT lines)", () => {
  it("removes running heads inside sentences", () => {
    expect(cleanLine("In plants, the symptoms can be mosaic formation, leaf rolling and curling, yellowing BIOLOGICAL CLASSIFICATION and vein clearing.", bio)).toBe(
      "In plants, the symptoms can be mosaic formation, leaf rolling and curling, yellowing and vein clearing.",
    );
    expect(cleanLine("fucoxanthin present in PLANT KINGDOM them.", bio)).toBe("fucoxanthin present in them.");
    expect(cleanLine("In females the ureters and STRUCTURAL ORGANISATION IN ANIMALS oviduct open seperately.", bio)).toBe("In females the ureters and oviduct open seperately.");
  });
  it("removes Reprint lines and the subject head", () => {
    expect(cleanLine("The determination Reprint 2026-27 BIOLOGY of complete nucleotide sequence.", bio)).toBe("The determination of complete nucleotide sequence.");
  });
  it("keeps a capitalised word that is not a running head", () => {
    expect(cleanLine("DNA is a long polymer.", bio)).toBe("DNA is a long polymer.");
  });
  it("restores powers of ten", () => {
    expect(cleanLine("Assuming human genome as 3 × 109 bp, how many?", bio)).toBe("Assuming human genome as 3 × 10⁹ bp, how many?");
    expect(cleanLine("E = 9 × 10–31 kg × 9 × 1014 m2/s2", phy)).toBe("E = 9 × 10⁻³¹ kg × 9 × 10¹⁴ m²/s²");
    expect(cleanLine("Since 1/4πε0 = 9.0 × 109 N m2/C2.", phy)).toBe("Since 1/4πε0 = 9.0 × 10⁹ N m²/C2.");
  });
  it("restores unit powers", () => {
    expect(cleanLine("= ½(50 N m–1 × 0.1 m) = 0.25 J", phy)).toBe("= ½(50 N m⁻¹ × 0.1 m) = 0.25 J");
  });
  it("writes chemical formulas with subscripts outside Physics", () => {
    expect(cleanLine("N2(g) + 3H2(g) gives 2NH3(g)", che)).toBe("N₂(g) + 3H₂(g) gives 2NH₃(g)");
    expect(cleanLine("It releases CO2 and H2O; glucose is C6H12O6.", bio)).toBe("It releases CO₂ and H₂O; glucose is C₆H₁₂O₆.");
  });
  it("leaves labels alone: lone symbols, Physics", () => {
    expect(cleanLine("Vitamin B12 and the C4 pathway.", bio)).toBe("Vitamin B12 and the C4 pathway.");
    expect(cleanLine("Resistors R1 and C2 in series; CO2 here is a label.", phy)).toBe("Resistors R1 and C2 in series; CO2 here is a label.");
  });
});

describe("lineKind", () => {
  it("finds list points, reader questions and contents lines", () => {
    expect(lineKind("(iii) The bases in two strands are paired through hydrogen bond.")).toBe("list");
    expect(lineKind("(a) Chameleon")).toBe("list");
    expect(lineKind("Can you find out why the distance between two polynucleotide chains in DNA remains almost constant?")).toBe("question");
    expect(lineKind("CHAPTER 5 MOLECULAR BASIS OF INHERITANCE 5.1 The DNA 5.2 The Search for Genetic Material")).toBe("toc");
    expect(lineKind("DNA is a long polymer of deoxyribonucleotides.")).toBe("text");
    expect(lineKind("What is the role of NADPH?")).toBe("question");
  });
});

describe("arrows and contents", () => {
  it("turns the broken arrow back into →", () => {
    expect(cleanLine("It means, if one chain has the polarity 5' à3' , the other has 3 ' à5 ' .", bio)).toBe("It means, if one chain has the polarity 5' → 3', the other has 3 ' → 5 '.");
    expect(cleanLine("information flows from DNAàRNAàProtein.", bio)).toBe("information flows from DNA → RNA → Protein.");
  });
  it("strips the contents list before the first sentence", () => {
    const t = "CHAPTER 5 MOLECULAR BASIS OF INHERITANCE 5.1 The DNA 5.2 The Search for Genetic Material 5.10 DNA Fingerprinting In the previous chapter, you have learnt the inheritance patterns.";
    expect(stripContents(t, ["5.1 The DNA", "5.2 The Search for Genetic Material", "5.10 DNA Fingerprinting"])).toBe("In the previous chapter, you have learnt the inheritance patterns.");
    expect(stripContents("DNA is a polymer.", ["5.1 The DNA"])).toBe("DNA is a polymer.");
  });
});
