import { afterEach, describe, expect, it, vi } from "vitest";
import { getLLM } from "./llm";

const env = { ...process.env };
afterEach(() => {
  process.env = { ...env };
  vi.unstubAllGlobals();
});

const ok = () => new Response(JSON.stringify({ content: [{ type: "text", text: "hi" }], usage: { input_tokens: 1, output_tokens: 1 } }), { status: 200 });

describe("noThinking", () => {
  it("turns thinking off for a 5.x model and drops the extra room", async () => {
    process.env.LLM_PROVIDER = "anthropic";
    process.env.ANTHROPIC_API_KEY = "k";
    process.env.LLM_MODEL = "claude-sonnet-5-5";
    const bodies: Record<string, unknown>[] = [];
    vi.stubGlobal("fetch", async (_u: string, init: RequestInit) => (bodies.push(JSON.parse(String(init.body))), ok()));
    const llm = getLLM();
    await llm.complete({ system: "", messages: [{ role: "user", content: "x" }], maxTokens: 500, noThinking: true });
    await llm.complete({ system: "", messages: [{ role: "user", content: "x" }], maxTokens: 500 });
    expect(bodies[0].thinking).toEqual({ type: "disabled" });
    expect(bodies[0].max_tokens).toBe(500);
    expect(bodies[1].thinking).toBeUndefined();
    expect(bodies[1].max_tokens).toBe(3000);
  });
  it("retries once with default thinking when the model refuses the switch", async () => {
    process.env.LLM_PROVIDER = "anthropic";
    process.env.ANTHROPIC_API_KEY = "k";
    process.env.LLM_MODEL = "claude-sonnet-5-5";
    const bodies: Record<string, unknown>[] = [];
    vi.stubGlobal("fetch", async (_u: string, init: RequestInit) => {
      bodies.push(JSON.parse(String(init.body)));
      return bodies.length === 1 ? new Response("thinking cannot be disabled", { status: 400 }) : ok();
    });
    const r = await getLLM().complete({ system: "", messages: [{ role: "user", content: "x" }], maxTokens: 500, noThinking: true });
    expect(r.text).toBe("hi");
    expect(bodies).toHaveLength(2);
    expect(bodies[1].thinking).toBeUndefined();
  });
});
