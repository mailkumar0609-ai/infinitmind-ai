import { describe, expect, it } from "vitest";
import { withinRun } from "./llm";

describe("withinRun", () => {
  it("starts no call after the time and shortens long waits", async () => {
    let t = 0;
    const seen: (number | undefined)[] = [];
    const llm = withinRun({ complete: async (r) => { seen.push(r.timeoutMs); return { text: "ok", model: "m", inputTokens: 1, outputTokens: 1 }; } }, 100, 50, () => t);
    await llm.complete({ messages: [], maxTokens: 1 });
    await llm.complete({ messages: [], maxTokens: 1, timeoutMs: 20 });
    t = 101;
    await expect(llm.complete({ messages: [], maxTokens: 1 })).rejects.toThrow(/503/);
    expect(seen).toEqual([50, 20]);
  });
});
