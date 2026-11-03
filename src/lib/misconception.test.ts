import { describe, expect, it } from "vitest";
import { detectMisconception, numericSlip, optionNumber } from "./misconception";

describe("optionNumber", () => {
  it("reads plain, scientific and fraction numbers", () => {
    expect(optionNumber("-3.2 m/s")).toBe(-3.2);
    expect(optionNumber("3 × 10^8 m/s")).toBeCloseTo(3e8);
    expect(optionNumber("2.5e-3 N")).toBeCloseTo(0.0025);
    expect(optionNumber("1/2 mv²")).toBe(0.5);
    expect(optionNumber("mitochondria")).toBeNull();
  });
});

describe("numericSlip", () => {
  it("names the slip", () => {
    expect(numericSlip(-5, 5)).toBe("sign");
    expect(numericSlip(50, 5)).toBe("powerOfTen");
    expect(numericSlip(0.005, 5)).toBe("powerOfTen");
    expect(numericSlip(10, 5)).toBe("factorTwo");
    expect(numericSlip(2.5, 5)).toBe("factorTwo");
    expect(numericSlip(5 * Math.PI, 5)).toBe("pi");
    expect(numericSlip(0.25, 4)).toBe("reciprocal");
    expect(numericSlip(25, 5)).toBe("square");
  });
  it("says nothing for unrelated or equal values", () => {
    expect(numericSlip(7, 5)).toBeNull();
    expect(numericSlip(5, 5)).toBeNull();
    expect(numericSlip(0, 5)).toBeNull();
  });
});

describe("detectMisconception", () => {
  it("prefers the number slip, then the wording trap", () => {
    expect(detectMisconception({ stem: "Find the velocity", chosenText: "-4 m/s", answerText: "4 m/s" })).toBe("sign");
    expect(detectMisconception({ stem: "Which of the following is NOT a hormone?", chosenText: "Insulin", answerText: "Keratin" })).toBe("notTrap");
    expect(detectMisconception({ stem: "Choose the correct combination of the following", chosenText: "a-i", answerText: "a-ii" })).toBe("combinationTrap");
    expect(detectMisconception({ stem: "Which organelle makes ATP?", chosenText: "Ribosome", answerText: "Mitochondria" })).toBeNull();
  });
});
