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
