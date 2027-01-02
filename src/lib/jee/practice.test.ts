import { expect, it } from "vitest";
import { checkPractice } from "./practice";

it("marks letters and numbers", () => {
  expect(checkPractice("multi", "A,C", "C,A")).toBe(true);
  expect(checkPractice("multi", "A,C", "A")).toBe(false);
  expect(checkPractice("one", "B", "B")).toBe(true);
  expect(checkPractice("num", [0.25, 0.25], ".25")).toBe(true);
  expect(checkPractice("num", [0.6, 0.61], "0.605")).toBe(true);
  for (const x of ["", "abc", "0.62", "1e1"]) expect(checkPractice("num", [0.6, 0.61], x)).toBe(false);
});
