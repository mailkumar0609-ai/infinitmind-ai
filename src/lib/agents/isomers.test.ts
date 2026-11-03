import { describe, expect, it } from "vitest";
import { countIsomers, isomerFactFor } from "./isomers";

const total = (f: string) => countIsomers(f)?.total;

describe("countIsomers", () => {
  it("alkanes", () => {
    expect([total("CH4"), total("C2H6"), total("C3H8"), total("C4H10"), total("C5H12"), total("C6H14")]).toEqual([1, 1, 1, 2, 3, 5]);
    expect(total("C7H16")).toBe(9);
  });
  it("C4H8 and C5H10", () => {
    expect(countIsomers("C4H8")).toMatchObject({ total: 5, openChain: 3, ring: 2 });
    expect(total("C5H10")).toBe(10);
  });
  it("with heteroatoms", () => {
    expect(total("C4H10O")).toBe(7);
    expect(total("C2H6O")).toBe(2);
    expect(total("C3H9N")).toBe(4);
    expect(total("C4H9Cl")).toBe(4);
    expect(total("C2H4")).toBe(1);
  });
  it("rejects impossible or too big formulas", () => {
    expect(countIsomers("C3H9")).toBeNull();
    expect(countIsomers("C9H20")).toBeNull();
    expect(countIsomers("XYZ")).toBeNull();
  });
});

describe("isomerFactFor", () => {
  it("only when the question is about isomers", () => {
    expect(isomerFactFor("How many structural isomers are possible for C4H10O?")).toContain(" 7 ");
    expect(isomerFactFor("Molar mass of C4H10O?")).toBeNull();
  });
});
