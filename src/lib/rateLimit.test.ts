import { describe, expect, it } from "vitest";
import { makeLimiter } from "./rateLimit";

describe("makeLimiter", () => {
  it("allows max calls per window per key, then frees up", () => {
    const l = makeLimiter(2, 1000);
    expect(l.take("a", 0)).toBe(true);
    expect(l.take("a", 10)).toBe(true);
    expect(l.take("a", 20)).toBe(false);
    expect(l.take("b", 20)).toBe(true);
    expect(l.take("a", 1005)).toBe(true);
  });
  it("a refused call is not counted", () => {
    const l = makeLimiter(1, 1000);
    expect(l.take("a", 0)).toBe(true);
    expect(l.take("a", 500)).toBe(false);
    expect(l.take("a", 1001)).toBe(true);
  });
});
