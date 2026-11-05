import { describe, expect, it } from "vitest";
import { formulaOptions, matchFormula, normaliseFormula } from "./formula";

const o = (...t: string[]) => t.map((text, i) => ({ label: "ABCD"[i], text }));
const Q = "A bob is suspended by a light string of length l, given a horizontal velocity v0. The string gets slack making an angle theta from the horizontal. Ratio of speed to initial speed is";
const pendulum = o(
  "(sin(theta) / (2 + 3 sin(theta)))^1/2",
  "(sin(theta))^1/2",
  "(1 / (2 + 3 sin(theta)))^1/2",
  "(cos(theta) / (2 + 3 sin(theta)))^1/2",
);

describe("normaliseFormula", () => {
  it("reads student-style maths", () => {
    expect(normaliseFormula("(sin(theta) / (2 + 3 sin(theta)))^1/2")).toBe("(sin(theta)/(2+3*sin(theta)))^(1/2)");
    expect(normaliseFormula("√(g l sin θ)")).toBe("sqrt(g*l*sin(theta))");
    expect(normaliseFormula("2 log10(x) + 3e8 y")).toBe("2*log10(x)+3e8*y");
    expect(normaliseFormula("v0 (1 + cos theta)")).toBe("v0*(1+cos(theta))");
  });
});

describe("formula options", () => {
  it("finds the letters, and ignores number and word options", () => {
    expect(formulaOptions(pendulum, Q)?.vars).toEqual(["theta"]);
    expect(formulaOptions(o("9 J", "18 J"), "mass 2 kg moves at 3 m/s; kinetic energy?")).toBeNull();
    expect(formulaOptions(o("A and C only", "B only"), "Which of A, B and C are correct only?")).toBeNull();
  });

  it("picks the option equal to the working at every sample (string goes slack at angle theta)", () => {
    const work = [
      { text: "speed when slack: T = 0, so v^2 = g l sin theta", name: "v2", expr: "g*l*sin(theta)" },
      { text: "energy: v0^2 = v^2 + 2 g l (1 + sin theta)", name: "u2", expr: "v2 + 2*g*l*(1 + sin(theta))" },
      { text: "ratio v/v0", name: "ratio", expr: "sqrt(v2/u2)" },
    ];
    expect(matchFormula(work, formulaOptions(pendulum, Q)!)).toBe("A");
  });

  it("matches nothing when a letter does not cancel or the working is wrong", () => {
    expect(matchFormula([{ text: "", name: "r", expr: "sqrt(g*sin(theta))" }], formulaOptions(pendulum, Q)!)).toBeNull();
    expect(matchFormula([{ text: "", name: "r", expr: "sqrt(1/(2+2*sin(theta)))" }], formulaOptions(pendulum, Q)!)).toBeNull();
  });
});

describe("formula options guard", () => {
  it("never treats chemical formulas as algebra", () => {
    expect(formulaOptions([{ label: "A", text: "O2" }, { label: "B", text: "CO2" }], "Which gas, O2 or CO2, is released?")).toBeNull();
  });
});

describe("two-symbol options in student and LaTeX styles", () => {
  const QC = "Two point charges q and 2q are a distance r apart. In terms of k, q and r the force is";
  const coulomb = (a: string, b: string, c: string, d: string) => o(a, b, c, d);
  const work = [{ text: "F = k q (2q) / r^2", name: "F", expr: "2*k*q^2/r^2" }];

  it("reads unicode powers, glued letters, ½ and \\frac", () => {
    expect(normaliseFormula("kq²/r")).toBe("k*q^(2)/r");
    expect(normaliseFormula("GMm/r²")).toBe("G*M*m/r^(2)");
    expect(normaliseFormula("2gl")).toBe("2*g*l");
    expect(normaliseFormula("½mv²")).toBe("(1/2)*m*v^(2)");
    expect(normaliseFormula("\\frac{kq^2}{2r}")).toBe("((k*q^2))/((2*r))"); // always bracketed: kq²/(2r)
    expect(normaliseFormula("v0 (1 + cos θ)")).toBe("v0*(1+cos(theta))");
  });

  it("picks the option equal to the working, whatever the typing style", () => {
    for (const set of [
      coulomb("kq²/r²", "kq/r", "2kq²/r²", "kq²/r"),
      coulomb("k q^2 / r^2", "k q / r", "2 k q^2 / r^2", "k q^2 / r"),
      coulomb("\\frac{kq^2}{r^2}", "\\frac{kq}{r}", "\\frac{2kq^2}{r^2}", "\\frac{kq^2}{r}"),
    ]) {
      const f = formulaOptions(set, QC)!;
      expect(f.vars.sort()).toEqual(["k", "q", "r"]);
      expect(matchFormula(work, f)).toBe("C");
    }
  });

  it("keeps G and g, M and m as different quantities", () => {
    const Qg = "A body of mass m is at distance r from a planet of mass M; G is the gravitational constant and g the field at r. The force is";
    const f = formulaOptions(o("GMm/r²", "gMm/r²", "Gm/r²", "GMm/r"), Qg)!;
    expect([...f.capLetters].sort()).toEqual(["g", "m"]); // option B uses a small g, so G and g stay apart too
    const right = [{ text: "F = G M m / r^2", name: "F", expr: "G*M*m/r^2" }];
    expect(matchFormula(right, f)).toBe("A");
    // the working that mixes up M and m matches nothing
    expect(matchFormula([{ text: "", name: "F", expr: "G*m*m/r^2" }], f)).toBeNull();
  });

  it("refuses typing that could mean two things, and word options", () => {
    expect(formulaOptions(coulomb("kq²/2r", "kq²/r", "kq/r", "2kq/r"), QC)).toBeNull(); // (kq²/2)·r or kq²/(2r)?
    expect(formulaOptions(coulomb("kq²/(2r)", "kq²/r", "kq/r", "2kq/r"), QC)).not.toBeNull();
    expect(formulaOptions(o("mv/rs", "mv", "mv/r", "m/r"), "mass m velocity v radius r s")).toBeNull();
    expect(formulaOptions(o("Both A and B", "A only", "B only", "None"), "Which of A and B is right?")).toBeNull();
    expect(formulaOptions(o("Both q and r", "Only r", "Only q", "Neither"), QC)).toBeNull();
  });
});
