import { describe, expect, it } from "vitest";
import { armFor, armsFor } from "./experiments";

const exp = { name: "x", arms: { a: 1, b: 2 }, fallback: "a", active: true };

describe("experiments", () => {
  it("same student, same arm; students spread over both arms", () => {
    expect(armFor("s1", exp)).toBe(armFor("s1", exp));
    const seen = new Set(Array.from({ length: 50 }, (_, i) => armFor(`s${i}`, exp)));
    expect(seen).toEqual(new Set(["a", "b"]));
  });
  it("a decided winner applies to everyone; an inactive experiment uses the fallback", () => {
    expect(armFor("anyone", exp, { x: "b" })).toBe("b");
    expect(armFor("anyone", exp, { x: "zzz" })).toMatch(/^[ab]$/);
    expect(armFor("anyone", { ...exp, active: false })).toBe("a");
  });
  it("armsFor returns arm names and values", () => {
    const r = armsFor("s1", { x: "b" }, [exp]);
    expect(r).toEqual({ arms: { x: "b" }, values: { x: 2 } });
  });
});
