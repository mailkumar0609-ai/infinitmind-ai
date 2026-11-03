import { describe, expect, it } from "vitest";
import { closeTo, evaluate } from "./safeMath";

describe("evaluate", () => {
  it("follows the usual order of operations", () => {
    expect(evaluate("2 + 3 * 4")).toBe(14);
    expect(evaluate("(2 + 3) * 4")).toBe(20);
    expect(evaluate("10 / 4 - 1")).toBe(1.5);
  });

  it("powers are right-associative and bind tighter than a minus sign", () => {
    expect(evaluate("2 ^ 3 ^ 2")).toBe(512);
    expect(evaluate("-2 ^ 2")).toBe(-4);
    expect(evaluate("2 ^ -1")).toBe(0.5);
  });

  it("reads scientific notation and the multiplication sign", () => {
    expect(evaluate("3e8 * 2")).toBe(6e8);
    expect(evaluate("6.63e-34 × 1e34")).toBeCloseTo(6.63, 10);
  });

  it("has constants and functions; angles are in radians", () => {
    expect(evaluate("sqrt(16) + abs(-3)")).toBe(7);
    expect(evaluate("sin(deg(30))")).toBeCloseTo(0.5, 10);
    expect(evaluate("ln(e)")).toBeCloseTo(1, 10);
    expect(evaluate("log10(1000)")).toBeCloseTo(3, 10);
    expect(evaluate("2 * pi")).toBeCloseTo(6.283185307, 8);
  });

  it("refuses anything that is not plain arithmetic", () => {
    for (const bad of ["process.exit()", "constructor", "1; 2", "2(3)", "foo(2)", "2 +", "((2)", "2 3", "1/0", "10^1000", "`x`", "a=1"]) {
      expect(() => evaluate(bad), bad).toThrow();
    }
    expect(() => evaluate("1+".repeat(150) + "1")).toThrow(/too long/);
  });
});

describe("closeTo", () => {
  it("compares with a relative tolerance", () => {
    expect(closeTo(100, 100.9)).toBe(true);
    expect(closeTo(100, 102)).toBe(false);
    expect(closeTo(0, 0)).toBe(true);
    expect(closeTo(1, 1.5, 0.5)).toBe(true);
  });
});
