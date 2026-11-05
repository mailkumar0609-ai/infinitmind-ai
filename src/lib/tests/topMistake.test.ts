import { describe, expect, it } from "vitest";
import { topMistake } from "./topMistake";

describe("topMistake", () => {
  it("prefers a concept gap with an NCERT passage; none when nothing is wrong", () => {
    const q = (n: number, mistake: string | null, passages = 0, outcome = "wrong") => ({ n, outcome, mistake: mistake as never, passages: Array(passages).fill(0) });
    expect(topMistake([q(1, "careless", 1), q(2, "concept-gap"), q(3, "concept-gap", 1)])?.n).toBe(3);
    expect(topMistake([q(1, null, 0, "correct")])).toBeNull();
  });
});
