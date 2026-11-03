import { describe, expect, it } from "vitest";
import { bestMatch, numberSet, searchTerms, wordOverlap } from "./questionMatch";

const bank = [
  { id: "q1", stem: "A body of mass 2 kg moves with a velocity of 3 m/s. Find its kinetic energy.", answer: "B", options: [{ label: "A", text: "9 J" }, { label: "B", text: "9 J (exact)" }] },
  { id: "q2", stem: "A body of mass 4 kg moves with a velocity of 3 m/s. Find its kinetic energy.", answer: "A", options: [{ label: "A", text: "18 J" }] },
  { id: "q3", stem: "Which organelle makes ATP?", answer: null, options: [] },
];

describe("questionMatch", () => {
  it("finds the same question with the same numbers, using the bank's key", () => {
    expect(bestMatch("A body of mass 2 kg moves with a velocity of 3 m/s. Find its kinetic energy", bank)).toEqual({ id: "q1", answer: "B", answerText: "9 J (exact)" });
  });
  it("does not match when a number differs", () => {
    expect(bestMatch("A body of mass 5 kg moves with a velocity of 3 m/s. Find its kinetic energy.", bank)).toBeNull();
  });
  it("does not match a question without an official key", () => {
    expect(bestMatch("Which organelle makes ATP?", bank)).toBeNull();
  });
  it("treats numbers as values (2.0 and 2 are the same)", () => {
    expect(numberSet("mass 2.0 kg and 3 m/s")).toEqual(["2", "3"]);
  });
  it("measures word overlap and picks search terms", () => {
    expect(wordOverlap("kinetic energy of a body", "kinetic energy of the body")).toBeGreaterThan(0.9);
    expect(searchTerms("Find the kinetic energy of a moving body")).toHaveLength(4);
  });
});
