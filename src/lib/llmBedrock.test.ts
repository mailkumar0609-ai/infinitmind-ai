import { describe, expect, it } from "vitest";
import type { LLMProvider, LLMRequest } from "./llm";
import { anthropicTransport, bedrockTransport, freeModelChain, freeTestModel, freeTestModels, freeToughModel, mayUseTestAi, openRouterModel, openRouterTransport } from "./llm";

describe("Claude transports", () => {
  it("Anthropic: model in the body, x-api-key header", () => {
    const t = anthropicTransport("k");
    expect(t.url("m")).toBe("https://api.anthropic.com/v1/messages");
    expect(t.headers["x-api-key"]).toBe("k");
    expect(t.body("m", { max_tokens: 5 })).toEqual({ model: "m", max_tokens: 5 });
  });
  it("OpenRouter: bearer key, converted model id, no providers that collect data", () => {
    const t = openRouterTransport("k");
    expect(t.url("m")).toBe("https://openrouter.ai/api/v1/messages");
    expect(t.headers.authorization).toBe("Bearer k");
    expect(t.body("claude-sonnet-5-5", { max_tokens: 5 })).toEqual({ model: "anthropic/claude-sonnet-5.5", max_tokens: 5, provider: { data_collection: "deny" } });
    expect(openRouterModel("claude-haiku-4-5-20251001")).toBe("anthropic/claude-haiku-4.5");
    expect(openRouterModel("claude-sonnet-5")).toBe("anthropic/claude-sonnet-5");
    expect(openRouterModel("anthropic/claude-haiku-5.5")).toBe("anthropic/claude-haiku-5.5");
  });
  it("OpenRouter free test mode: one free model, listed accounts only", () => {
    const env = { LLM_PROVIDER: "openrouter", OPENROUTER_TEST_MODEL: "z-ai/glm-5.3:free", OPENROUTER_TEST_EMAILS: "Me@x.com, b@x.com" };
    expect(freeTestModel(env)).toBe("z-ai/glm-5.3:free");
    expect(freeTestModel({ ...env, OPENROUTER_TEST_MODEL: "z-ai/glm-5.3" })).toBeUndefined();
    expect(freeTestModel({ ...env, LLM_PROVIDER: "anthropic" })).toBeUndefined();
    expect(mayUseTestAi("me@X.com", env)).toBe(true);
    expect(mayUseTestAi("student@x.com", env)).toBe(false);
    expect(mayUseTestAi(null, env)).toBe(false);
    expect(mayUseTestAi("me@x.com", {})).toBe(false);
    expect(freeToughModel({ ...env, OPENROUTER_TEST_TOUGH_MODEL: "b/c:free" })).toBe("b/c:free");
    expect(freeToughModel({ OPENROUTER_TEST_TOUGH_MODEL: "b/c:free" })).toBeUndefined();
    const t = openRouterTransport("k", "a/general:free");
    expect(t.body("claude-sonnet-5-5", { max_tokens: 9000 })).toEqual({ model: "a/general:free", max_tokens: 8000, thinking: { type: "enabled", budget_tokens: 3500 } });
    expect(t.body("claude-haiku-5-5", { max_tokens: 400, thinking: { type: "disabled" } })).toEqual({ model: "a/general:free", max_tokens: 400, thinking: { type: "disabled" } });
    expect(t.body("z-ai/glm-5.3:free", { max_tokens: 9000, thinking: { type: "disabled" } })).toEqual({ model: "z-ai/glm-5.3:free", max_tokens: 16000, output_config: { effort: "high" }, provider: { data_collection: "deny" } });
    expect(t.timeoutMs?.(10_000)).toBe(40_000);
    expect(t.timeoutMs?.(42_000)).toBe(230_000);
    expect(openRouterTransport("k").timeoutMs).toBeUndefined();
  });
  it("a full free model hands over to the next and is left alone for a minute", async () => {
    expect(freeTestModels({ LLM_PROVIDER: "openrouter", OPENROUTER_TEST_MODEL: "a:free, b:free,paid" })).toEqual(["a:free", "b:free"]);
    const asked: LLMRequest[] = [];
    let time = 0;
    const down = new Set(["a:free"]);
    const inner: LLMProvider = {
      complete: async (r) => {
        asked.push(r);
        if (down.has(r.model!)) throw new Error("LLM request failed: 429 busy");
        return { text: r.model!, model: r.model!, inputTokens: 0, outputTokens: 0 };
      },
    };
    const chain = freeModelChain(inner, ["a:free", "b:free"], () => time);
    const ask = async (model?: string) => (await chain.complete({ messages: [], model })).text;
    expect(await ask("claude-haiku-5-5")).toBe("b:free");
    expect(asked.map((r) => r.model)).toEqual(["a:free", "b:free"]);
    expect(asked[1].noThinking).toBe(true);
    expect(await ask()).toBe("b:free");
    expect(asked).toHaveLength(3);
    down.clear();
    time = 61_000;
    expect(await ask()).toBe("a:free");
    expect(await ask("b:free")).toBe("b:free");
    down.add("a:free").add("b:free");
    await expect(ask()).rejects.toThrow("429");
  });
  it("Bedrock: model in the URL (encoded), bearer token, bedrock version, no model field", () => {
    const t = bedrockTransport("tok", "ap-southeast-2");
    expect(t.url("apac.anthropic.claude-sonnet-4-5-20250929-v1:0")).toBe(
      "https://bedrock-runtime.ap-southeast-2.amazonaws.com/model/apac.anthropic.claude-sonnet-4-5-20250929-v1%3A0/invoke",
    );
    expect(t.headers.authorization).toBe("Bearer tok");
    const b = t.body("m", { max_tokens: 5 });
    expect(b).toEqual({ anthropic_version: "bedrock-2023-05-31", max_tokens: 5 });
    expect("model" in b).toBe(false);
  });
});

describe("temperature only for models that still accept it", () => {
  it("the Claude 5 family and later get none; older models and other providers keep it", async () => {
    const { noTemperature } = await import("./llm");
    for (const m of ["anthropic.claude-sonnet-5-5", "us.anthropic.claude-opus-5-5", "global.anthropic.claude-haiku-5-5", "claude-fable-5-1", "eu.anthropic.claude-sonnet-5"]) expect(noTemperature(m), m).toBe(true);
    for (const m of ["eu.anthropic.claude-sonnet-4-5-20250929-v1:0", "anthropic.claude-haiku-4-5-20251001-v1:0", "claude-opus-4-8", "gemini-2.5-flash"]) expect(noTemperature(m), m).toBe(false);
  });
});
