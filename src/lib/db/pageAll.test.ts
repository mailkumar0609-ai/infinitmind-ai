import { describe, expect, it } from "vitest";
import { pageAll, PAGE, PARALLEL_PAGES } from "./pageAll";

const source = (n: number) => {
  const calls: number[] = [];
  const q = async (from: number, to: number) => {
    calls.push(from);
    return { data: Array.from({ length: Math.max(0, Math.min(n, to + 1) - from) }, (_, i) => from + i), error: null };
  };
  return { q, calls };
};

describe("pageAll", () => {
  it("returns every row in order, across several parallel rounds", async () => {
    for (const n of [0, 5, PAGE, PAGE * PARALLEL_PAGES, PAGE * PARALLEL_PAGES + 1, 9_876]) {
      const { q } = source(n);
      const rows = await pageAll<number>(q);
      expect(rows.length).toBe(n);
      expect(rows.every((r, i) => r === i)).toBe(true);
    }
  });
  it("throws on a database error", async () => {
    await expect(pageAll(async () => ({ data: null, error: new Error("x") }), "boom")).rejects.toThrow("boom");
  });
});
