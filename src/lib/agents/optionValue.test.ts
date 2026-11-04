import { describe, expect, it } from "vitest";
import { optionValue, ratioParts, sameRatio } from "./optionValue";

/** Every NEET option style the photo solver must read correctly (Physics, Chemistry, Biology). */
const CASES: [string, number | null][] = [
  // physics
  ["2.5 m/s", 2.5], ["9 J", 9], ["-2 eV", -2], ["−13.6 eV", -13.6], ["2 × 10⁻³ m", 0.002], ["6.6 x 10^-34 J s", 6.6e-34],
  ["1.5 × 10^8", 1.5e8], ["3e8 m/s", 3e8], ["√2", Math.SQRT2], ["2√2 m/s", 2 * Math.SQRT2], ["1/√2", Math.SQRT1_2],
  ["√(3) N", Math.sqrt(3)], ["2π", 2 * Math.PI], ["π/2 rad", Math.PI / 2], ["4π × 10^-7", 4 * Math.PI * 1e-7],
  ["Zero", 0], ["half", 0.5], ["10 Ω", 10], ["2 rad/s", 2], ["1,200 N", 1200], ["3/4", 0.75], ["(1/2) J", 0.5],
  // chemistry
  ["0.0591 V", 0.0591], ["+3", 3], ["1.8 × 10⁻⁵", 1.8e-5], ["22.4 L", 22.4], ["4 mol", 4], ["sp3", null], ["CH4", null],
  // biology / ratios
  ["25%", 25], ["1:2", 0.5], ["3 : 1", 3], ["Mitochondria", null], ["Both A and B", null],
];

describe("optionValue", () => {
  it.each(CASES)("%s", (text, want) => {
    const v = optionValue(text);
    if (want === null) expect(v).toBeNull();
    else expect(v).toBeCloseTo(want, 12 - Math.max(0, Math.round(Math.log10(Math.abs(want) || 1))));
  });
});

describe("ratios", () => {
  it("reads multi-part ratios and compares proportions", () => {
    expect(ratioParts("9:3:3:1")).toEqual([9, 3, 3, 1]);
    expect(ratioParts("1 : 2 : 1")).toEqual([1, 2, 1]);
    expect(ratioParts("2.5 m/s")).toBeNull();
    expect(optionValue("9:3:3:1")).toBeNull();
    expect(sameRatio([18, 6, 6, 2], [9, 3, 3, 1])).toBe(true);
    expect(sameRatio([1, 2, 1], [1, 1, 2])).toBe(false);
  });
});
