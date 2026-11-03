import { describe, expect, it } from "vitest";
import { parseCircuit, solveCircuit } from "./circuit";

const solve = (raw: unknown) => solveCircuit(parseCircuit(raw)!);

describe("circuit solver", () => {
  it("series and parallel: 6 Ω ∥ 3 Ω, then 2 Ω, across 12 V → 3 A", () => {
    const r = solve({
      parts: [
        { id: "E", type: "V", a: "P", b: "N", value: 12 },
        { id: "R1", type: "R", a: "P", b: "X", value: 2 },
        { id: "R2", type: "R", a: "X", b: "N", value: 6 },
        { id: "R3", type: "R", a: "X", b: "N", value: 3 },
      ],
      ask: { kind: "current", id: "E" },
    });
    expect(r.unit).toBe("A");
    expect(r.value).toBeCloseTo(3, 9);
  });

  it("current and voltage of one resistor", () => {
    const parts = [
      { id: "E", type: "V", a: "P", b: "N", value: 12 },
      { id: "R1", type: "R", a: "P", b: "X", value: 2 },
      { id: "R2", type: "R", a: "X", b: "N", value: 6 },
      { id: "R3", type: "R", a: "X", b: "N", value: 3 },
    ];
    expect(solve({ parts, ask: { kind: "current", id: "R2" } }).value).toBeCloseTo(1, 9);
    expect(solve({ parts, ask: { kind: "voltage", id: "R3" } }).value).toBeCloseTo(6, 9);
  });

  it("balanced Wheatstone bridge: no current in the middle resistor", () => {
    const parts = [
      { id: "E", type: "V", a: "A", b: "C", value: 10 },
      { id: "P", type: "R", a: "A", b: "B", value: 2 },
      { id: "Q", type: "R", a: "B", b: "C", value: 4 },
      { id: "R", type: "R", a: "A", b: "D", value: 3 },
      { id: "S", type: "R", a: "D", b: "C", value: 6 },
      { id: "G", type: "R", a: "B", b: "D", value: 5 },
    ];
    expect(solve({ parts, ask: { kind: "current", id: "G" } }).value).toBeCloseTo(0, 9);
    // (2+4) ∥ (3+6) = 3.6 Ω → 10/3.6
    expect(solve({ parts, ask: { kind: "current", id: "E" } }).value).toBeCloseTo(10 / 3.6, 9);
  });

  it("unbalanced bridge, equivalent resistance between two points", () => {
    const r = solve({
      parts: [
        { id: "R1", type: "R", a: "A", b: "B", value: 1 },
        { id: "R2", type: "R", a: "B", b: "C", value: 2 },
        { id: "R3", type: "R", a: "A", b: "D", value: 2 },
        { id: "R4", type: "R", a: "D", b: "C", value: 1 },
        { id: "R5", type: "R", a: "B", b: "D", value: 1 },
      ],
      ask: { kind: "resistance", a: "A", b: "C" },
    });
    expect(r.unit).toBe("Ω");
    expect(r.value).toBeCloseTo(1.4, 9); // known result for this bridge
  });

  it("plain wires join points, and an internal resistance is its own part", () => {
    const r = solve({
      parts: [
        { id: "E", type: "V", a: "P", b: "Q", value: 6 },
        { id: "r", type: "R", a: "Q", b: "N", value: 1 },
        { id: "w1", type: "W", a: "P", b: "P2" },
        { id: "R1", type: "R", a: "P2", b: "N", value: 5 },
      ],
      ask: { kind: "current", id: "E" },
    });
    expect(r.value).toBeCloseTo(1, 9);
  });

  it("refuses broken input", () => {
    expect(parseCircuit({ parts: [{ id: "R1", type: "R", a: "A", b: "A", value: 1 }], ask: { kind: "current", id: "R1" } })).toBeNull();
    expect(parseCircuit({ parts: [{ id: "R1", type: "R", a: "A", b: "B", value: -1 }], ask: { kind: "current", id: "R1" } })).toBeNull();
    expect(parseCircuit({ parts: [{ id: "R1", type: "X", a: "A", b: "B", value: 1 }], ask: { kind: "current", id: "R1" } })).toBeNull();
    expect(parseCircuit({ parts: [{ id: "R1", type: "R", a: "A", b: "B", value: 1 }], ask: { kind: "current", id: "nope" } })).toBeNull();
    expect(() => solve({ parts: [{ id: "R1", type: "R", a: "A", b: "B", value: 1 }], ask: { kind: "current", id: "R1" } })).toThrow(/no battery/);
    expect(() => solve({ parts: [{ id: "E", type: "V", a: "A", b: "B", value: 1 }, { id: "w", type: "W", a: "A", b: "B" }], ask: { kind: "current", id: "E" } })).toThrow(/no single solution/);
  });
});
