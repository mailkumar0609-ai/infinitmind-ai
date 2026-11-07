import { describe, expect, it } from "vitest";
import { cleanLine, figureRefs, lineIssue } from "./ncertLineQuality";

describe("NCERT line quality (real lines from the reader)", () => {
  it("keeps real facts", () => {
    for (const s of [
      "Since the velocity vectors v and v′ are always perpendicular to the position vectors, the angle between them is also Δθ.",
      "When an object follows a circular path at a constant speed, the motion of the object is called uniform circular motion.",
      "The acceleration is directed towards the centre of the circle.",
      "Ribosomes were first observed under the electron microscope as dense particles by George Palade (1953).",
      "The bond angle in water is 104.5° due to the two lone pairs on oxygen.",
    ])
      expect(lineIssue(s), s).toBeNull();
  });
  it("drops flattened equations", () => {
    expect(lineIssue("(3.37) : ( ) h g v   –   Or, ( ) h 2g (3.41) Horizontal range of a projectile")).toBe("garbled_math");
    expect(lineIssue("(4.20b), we get ( ) max – mg sin cos mv cos sin R + = θ µ θ θ µ θ or max 1 – tan v Rg tan µ θ µ θ + = (4.21) Comparing this with Eq.")).toBe("garbled_math");
  });
  it("drops questions, captions, examples and cut-off lines", () => {
    expect(lineIssue("Find the resultant velocity of the boat.")).toBe("question");
    expect(lineIssue("(b) Displacement Δr and average velocity v of a particle.")).toBe("question");
    expect(lineIssue("Neglecting air resistance, find the time taken by the stone to reach the ground, and the speed with which it hits the ground.")).toBe("question");
    expect(lineIssue("Fig. 3.14 The components vx and vy of velocity v and the angle θ it makes with x-axis.")).toBe("caption");
    expect(lineIssue("Winds starts blowing after sometime with a speed of 12 m s–1 in east to west direction.")).toBe("example");
    expect(lineIssue("Maximum height of a projectile The maximum height hm reached by the projectile can be calculated by substituting t = tm in Eq.")).toBe("cut_off");
    expect(lineIssue("Suppose an object is moving with uniform speed v in a circle of radius R as shown in Fig. 3.18.")).toBe("question");
  });
});

describe("more real cases", () => {
  it("captions or tables run into text, calculations, stray symbols, too long", () => {
    expect(lineIssue("Sugar Peripheral Protein Phospholipid bilayer Cholesterol Figure 8.4 Fluid mosaic model of plasma membrane An improved model was proposed by Singer and Nicolson (1972).")).toBe("caption");
    expect(lineIssue("As a result Fig. 4.4 Resonance in CO3 2–, I, II and III represent the three canonical forms.")).toBe("caption");
    expect(lineIssue("A number of organised flattened membranous sacs called the thylakoids, are present in the stroma (Figure 8.8).")).toBeNull();
    expect(lineIssue("The angle between sp3 hybrid orbital is 109.5° as shown in Fig. 4.12.")).toBeNull();
    expect(lineIssue("The angular speed ω is given by ω = 2π/T = 2π × 7/100 = 0.44 rad/s The linear speed v is : v =ω R = 0.44 s-1 × 12 cm")).not.toBeNull();
    expect(lineIssue("The molar mass is M = 2 × 16 = 32 g in this case for oxygen gas")).toBe("example");
    expect(lineIssue("Its bond order, therefore, is ô (4 – 2) 1.")).toBe("garbled_math");
    expect(lineIssue("Let us now find the magnitude of the acceleration.")).toBe("question");
    expect(lineIssue("Shape of molecules/ ions Hybridisation Atomic orbitals Examples Square planar dsp2 d+s+p(2) [Ni(CN)4]2–, [Pt(Cl)4]2– Trigonal bipyramidal sp3d s+p(3)+d PF5, PCl5 Square pyramidal sp3d2 s+p(3)+d(2) BrF5 Octahedral sp3d2 d2sp3 s+p(3)+d(2) d(2)+s+p(3) SF6, [CrF6]3– [Co(NH3 6]3+ Now the five orbitals i.e., one s, three p and one d orbitals are available for hybridisation to yield a set of five sp3d hybrid orbitals which are directed towards the five corners")).toBe("too_long");
  });
  it("lines that lean on the one before are not shown alone (the checked AI writer may still use them)", () => {
    expect(lineIssue("So structure (a) is most stable.", { alone: true })).toBe("needs_context");
    expect(lineIssue("It is a site for active ribosomal RNA synthesis.", { alone: true })).toBe("needs_context");
    expect(lineIssue("It is a site for active ribosomal RNA synthesis.")).toBeNull();
    expect(lineIssue("Hence, arrangement (b) is more stable than the other one.", { alone: true })).toBe("needs_context");
  });
  it("display clean-up", () => {
    expect(cleanLine("Since no unpaired electron is present in hydrogen molecule, therefore, it is diamagnetic. 2.")).toBe("Since no unpaired electron is present in hydrogen molecule, therefore, it is diamagnetic.");
    expect(cleanLine("they have the same magnitude and the same direction.** Figure")).toBe("they have the same magnitude and the same direction. Figure");
  });
});

describe("figures", () => {
  const figs = new Set(["3.18", "8.8"]);
  it("finds the figures a line refers to", () => {
    expect(figureRefs("The velocity vectors v and v′ are as shown in Fig. 3.18(a1). Δv is obtained in Fig. 3.18 (a2).")).toEqual(["3.18"]);
    expect(figureRefs("Thylakoids are present in the stroma (Figure 8.8).")).toEqual(["8.8"]);
  });
  it("a line that needs a figure is kept only when the figure exists (shown under it)", () => {
    const l = "The velocity vectors v and v′ are as shown in Fig. 3.18(a1), using the triangle law of vector addition.";
    expect(lineIssue(l, { alone: true, figures: figs })).toBeNull();
    expect(lineIssue(l, { alone: true, figures: new Set() })).toBe("needs_figure");
    expect(lineIssue("The time interval Δt decreases from (a) to (c) where it is zero.", { alone: true, figures: figs })).toBe("needs_context");
  });
  it("a lost arrow turned into a letter is caught", () => {
    expect(lineIssue("In Fig. 3.18(c), ΔtŽ 0 and the average acceleration becomes the instantaneous acceleration.")).toBe("garbled_math");
  });
});

describe("symbols the PDF lost, put back", () => {
  it("fixes arrows, ×, primes, unit vectors and powers", () => {
    expect(cleanLine("In the limit ∆t ® 0, the line P1P2 becomes tangent to the curve.", "phy11-ch02-x")).toBe("In the limit ∆t → 0, the line P1P2 becomes tangent to the curve.");
    expect(cleanLine("The moon is at a distance of 3.84 ´ 105 km from the earth.", "phy11-ch07-x")).toBe("The moon is at a distance of 3.84 × 10⁵ km from the earth.");
    expect(cleanLine("unit vectors along the axes are ɵi, ɵj and ˆk, and iˆ is along x.", "phy11-ch03-x")).toBe("unit vectors along the axes are î, ĵ and k̂, and î is along x.");
    expect(cleanLine("The unit of specific heat capacity is J kg–1 K–1.", "phy11-ch10-x")).toBe("The unit of specific heat capacity is J kg⁻¹ K⁻¹.");
    expect(cleanLine("water has small amounts of ions (~10–7M) of each kind.", "che12-ch02-x")).toBe("water has small amounts of ions (~10⁻⁷M) of each kind.");
  });
  it("writes chemistry the way the book prints it", () => {
    expect(cleanLine("Zn(s) + Cu2+(aq) ® Zn2+ (aq) + Cu(s) and 2H2O + 2F2 → O2", "che12-ch02-x")).toBe("Zn(s) + Cu²⁺(aq) → Zn²⁺ (aq) + Cu(s) and 2H₂O + 2F₂ → O₂");
    expect(cleanLine("anions (e.g., Cl–, NO3 –, SO42–, NH4+) and OH– ions with 4e– here", "che11-ch06-x")).toBe("anions (e.g., Cl⁻, NO₃⁻, SO₄²⁻, NH₄⁺) and OH⁻ ions with 4e⁻ here");
    expect(cleanLine("The electronic configuration of Li is 1s22s1 and of Ne is 1s22s22p6.", "che11-ch02-x")).toBe("The electronic configuration of Li is 1s²2s¹ and of Ne is 1s²2s²2p⁶.");
    expect(cleanLine("Ammonia forms a complex with it to give [Zn(NH3)4]2+.", "che11-x")).toBe("Ammonia forms a complex with it to give [Zn(NH₃)₄]²⁺.");
    expect(cleanLine("chain CH3 – CH – CH2– CH2 – CH3 has bonds; R¢ differs.", "che11-ch08-x")).toBe("chain CH₃ – CH – CH₂– CH₂ – CH₃ has bonds; R′ differs.");
  });
  it("never writes formulas in Physics", () => {
    expect(cleanLine("The charges q1 and C2 are at rest here.", "phy12-ch01-x")).toBe("The charges q1 and C2 are at rest here.");
  });
  it("drops lines whose symbols cannot be recovered", () => {
    expect(lineIssue("the displacement current is id (= ✒0 (d✂E/dt)) in the gap here.")).toBe("garbled_math");
    expect(lineIssue("If ˆ ˆ ˆ,, i j k do not occur in cyclic order, the product is negative.")).toBe("garbled_math");
    expect(lineIssue("The equations of motion give v2 = u2 + 2as for constant acceleration.")).toBe("garbled_math");
    expect(lineIssue("Physics EXAMPLE 1.5 In the same way, the force on q1 due to q3 is given.")).toBe("example");
    expect(lineIssue("Quartz is extensively used as a piezoelectric material, it contains ___________.")).toBe("question");
  });
});

