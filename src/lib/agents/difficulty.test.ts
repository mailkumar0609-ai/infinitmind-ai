import { expect, it } from "vitest";
import type { LLMProvider } from "@/lib/llm";
import { levelOf, rateDifficulty } from "./difficulty";

const say = (x: unknown): LLMProvider => ({ complete: async () => ({ text: JSON.stringify(x), model: "t", inputTokens: 1, outputTokens: 1 }) });
const items = Array.from({ length: 12 }, (_, i) => ({ id: `q${i + 1}`, exam: "neet", text: "x" }));

it("keeps whole numbers from 1 to 5 for questions that were asked", async () => {
  const r = await rateDifficulty(items, say([{ n: 1, d: 1 }, { n: 2, d: 3 }, { n: 3, d: 5 }, { n: 4, d: 0 }, { n: 5, d: 9 }, { n: 99, d: 2 }, { n: 6, d: "x" }]));
  expect([...r]).toEqual([["q1", 0], ["q2", 0.5], ["q3", 1]]);
});
it("throws away a reply that gives everything the same number", async () => {
  expect((await rateDifficulty(items, say(items.map((_, i) => ({ n: i + 1, d: 3 }))))).size).toBe(0);
});
it("names the levels", () => expect([0, 0.25, 0.5, 0.75, 1, null].map(levelOf)).toEqual(["easy", "easy", "medium", "hard", "hard", null]));
