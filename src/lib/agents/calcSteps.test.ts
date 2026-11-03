import { describe, expect, it } from "vitest";
import { parseWork, runWork, show } from "./calcSteps";
import { evaluate, validName } from "./safeMath";

describe("calculator variables", () => {
  it("uses earlier values and refuses unknown names or reserved ones", () => {
    expect(evaluate("r_p + 2", { r_p: 2 })).toBe(4);
    expect(() => evaluate("x + 1")).toThrow(/Unknown name/);
    expect(validName("sqrt")).toBe(false);
    expect(validName("pi")).toBe(false);
    expect(validName("R1")).toBe(true);
    expect(validName("1R")).toBe(false);
  });
});

describe("runWork", () => {
  it("evaluates named steps in order", () => {
    const work = parseWork([
      { text: "6 Ω and 3 Ω in parallel", name: "Rp", expr: "6*3/(6+3)" },
      { text: "add the 2 Ω in series", name: "R", expr: "Rp + 2" },
      { text: "Ohm's law", name: "I", expr: "12/R" },
    ])!;
    const r = runWork(work);
    expect(r.vars.i).toBe(3);
    expect(r.steps.map((s) => s.value)).toEqual([2, 4, 3]);
  });
  it("refuses bad shapes, unknown names and redefinitions", () => {
    expect(parseWork([])).toBeNull();
    expect(parseWork([{ name: "sqrt", expr: "1" }])).toBeNull();
    expect(parseWork("x")).toBeNull();
    expect(() => runWork(parseWork([{ name: "a", expr: "b + 1" }])!)).toThrow(/Unknown name/);
    expect(() => runWork(parseWork([{ name: "a", expr: "1" }, { name: "A", expr: "2" }])!)).toThrow(/twice/);
  });
  it("shows values readably", () => {
    expect(show(2.66666)).toBe("2.667");
    expect(show(3e8)).toBe("3 × 10^8");
    expect(show(0.0005)).toBe("5 × 10^-4");
  });
});
