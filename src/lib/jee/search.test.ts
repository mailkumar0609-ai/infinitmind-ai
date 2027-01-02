import { expect, it } from "vitest";
import text from "../../../data/processed/jee_question_text.json";
import { findQuestions, oneLetterOff, searchWords } from "./search";

const rows = Object.entries(text as Record<string, string>).map(([id, t]) => ({ id, text: t }));
it("keeps the words that say something", () => expect(searchWords("Find the value of a Capacitor in the circuit, capacitor")).toEqual(["capacitor", "circuit"]));
it("needs every word, and finds official questions newest first", () => {
  expect(findQuestions([{ id: "1", text: "A capacitor and a battery" }, { id: "2", text: "A battery" }], "battery capacit", 9).hits.map((h) => h.id)).toEqual(["1"]);
  const r = findQuestions(rows, "capacitor", 10);
  expect(r.total).toBeGreaterThan(40);
  expect(r.hits[0].id.slice(0, 4)).toBe("2026");
  expect(findQuestions(rows, "(.*)+$ [", 10).total).toBe(0);
  expect(findQuestions(rows, "", 10)).toEqual({ hits: [], total: 0 });
});
it("forgives one wrong letter in a long word, after the exact ones", () => {
  const three = [{ id: "3", text: "a capacltor" }, { id: "1", text: "a capacitor" }, { id: "4", text: "a caption" }];
  expect(findQuestions(three, "capacitor", 9).hits.map((h) => h.id)).toEqual(["1", "3"]);
  expect([oneLetterOff("abc", "abc"), oneLetterOff("abc", "abcd"), oneLetterOff("abc", "axc"), oneLetterOff("abc", "xyc")]).toEqual([true, true, true, false]);
});
