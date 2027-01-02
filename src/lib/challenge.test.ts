import { expect, it } from "vitest";
import { CODE_RE, newCode, publicName, ranking } from "./challenge";

it("makes codes the database accepts", () => {
  const codes = Array.from({ length: 200 }, newCode);
  expect(codes.every((c) => CODE_RE.test(c))).toBe(true);
  expect(new Set(codes).size).toBe(200);
});
it("shows a first name only for adults", () => {
  expect([publicName("Asha Devi", false), publicName("Asha Devi", true), publicName("Asha", null), publicName(" ", false)]).toEqual(["Asha", null, null, null]);
});
it("ranks finished players, equal results share a place", () => {
  const p = (right: number | null, me = false) => ({ me, name: null, right, marks: [] });
  expect(ranking([p(null), p(3), p(5), p(3, true)]).map((x) => [x.place, x.right, x.me])).toEqual([[1, 5, false], [2, 3, true], [2, 3, false], [null, null, false]]);
});
