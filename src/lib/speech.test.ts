import { describe, expect, it } from "vitest";
import { sentences, speakable } from "./speech";

describe("what the teacher says", () => {
  it("reads abbreviations, formulas and symbols like a teacher", () => {
    expect(speakable("RNA polymerase II transcribes hnRNA (precursor of mRNA) [3].")).toBe("R N A polymerase 2 transcribes h n R N A, that is, precursor of m R N A.");
    expect(speakable("heterogeneous nuclear RNA (hnRNA) is made")).toBe("heterogeneous nuclear R N A, also called h n R N A, is made");
    expect(speakable("rRNAs (28S, 18S, and 5.8S) are made")).toBe("r R N A's, namely 28 S, 18 S, and 5 point 8 S, are made");
    expect(speakable("Ca(OH)2 and factor rho, section 5.5.3")).toBe("Ca O H 2 and factor roe, section 5 point 5 point 3");
    expect(speakable("Water H₂O and CO₂ e.g. in plants.")).toBe("Water H 2 O and C O 2 for example, in plants.");
    expect(speakable("The ions Cu²⁺ and Cl⁻ form.")).toBe("The ions Cu 2 plus and Cl minus form.");
    expect(speakable("Speed is 3 × 10⁸ m s⁻¹.")).toBe("Speed is 3 times 10 to the power 8 metre per second.");
    expect(speakable("28S, 18S and 5.8S rRNAs")).toBe("28 S, 18 S and 5 point 8 S r R N A's");
    expect(speakable("ΔG = ΔH − TΔS at 25 °C")).toContain("delta G equals delta H");
    expect(speakable("NEET asks NCERT lines")).toBe("neet asks N C E R T lines");
    expect(speakable("capping at the 5'-end. RNA polymerase I — tRNA")).toBe("capping at the 5 prime end. R N A polymerase 1, t R N A");
  });
  it("reads steps and Hindi", () => {
    expect(speakable("1. Find the gene. 2. Copy it.")).toBe("Step 1. Find the gene. Step 2. Copy it.");
    expect(speakable("A → B, जैसे e.g. DNA", "hi")).toBe("A से बनता है B, जैसे उदाहरण के लिए, D N A");
  });
  it("splits sentences for natural pauses", () => {
    expect(sentences("First point. Second one! Third? चौथा। Fifth")).toEqual(["First point.", "Second one!", "Third?", "चौथा।", "Fifth"]);
    expect(sentences("Value is 5.8 here. Next.")).toEqual(["Value is 5.8 here.", "Next."]);
  });
});
