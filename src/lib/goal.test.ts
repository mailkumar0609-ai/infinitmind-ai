import { describe, expect, it } from "vitest";
import { parseTargetScore } from "./goal";

describe("parseTargetScore", () => {
  it("accepts 100–720, clears on empty, rejects the rest", () => {
    expect(parseTargetScore("650")).toBe(650);
    expect(parseTargetScore(" 720 ")).toBe(720);
    expect(parseTargetScore("")).toBeNull();
    expect(parseTargetScore("99")).toBeUndefined();
    expect(parseTargetScore("721")).toBeUndefined();
    expect(parseTargetScore("6.5e2")).toBeUndefined();
    expect(parseTargetScore("-5")).toBeUndefined();
  });
});
