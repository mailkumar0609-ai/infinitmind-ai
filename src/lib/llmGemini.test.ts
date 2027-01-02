import { afterEach, describe, expect, it, vi } from "vitest";
import { geminiSchema, getLLM, isOverloaded, llmConfigured, toGeminiContents, withFallback } from "./llm";

const env = { ...process.env };
afterEach(() => {
  process.env = { ...env };
  vi.unstubAllGlobals();
});

describe("Gemini provider", () => {
  it("is configured by LLM_PROVIDER=gemini, GEMINI_API_KEY and LLM_MODEL", () => {
    process.env.LLM_PROVIDER = "gemini";
    delete process.env.GEMINI_API_KEY;
    process.env.LLM_MODEL = "gemini-flash";
    expect(llmConfigured()).toBe(false);
    process.env.GEMINI_API_KEY = "k";
    expect(llmConfigured()).toBe(true);
  });

  it("maps messages and pictures", () => {
    expect(toGeminiContents([{ role: "user", content: "hi", images: [{ mediaType: "image/png", data: "AA" }] }, { role: "assistant", content: "ok" }])).toEqual([
      { role: "user", parts: [{ inlineData: { mimeType: "image/png", data: "AA" } }, { text: "hi" }] },
      { role: "model", parts: [{ text: "ok" }] },
    ]);
  });

  it("drops schema keys Gemini rejects", () => {
    expect(geminiSchema({ type: "object", additionalProperties: false, properties: { n: { type: "integer", enum: [10, 15] }, s: { type: "string", enum: ["a"] } } })).toEqual({
      type: "object",
      properties: { n: { type: "integer" }, s: { type: "string", enum: ["a"] } },
    });
  });

  it("sends text and reads the reply and token counts", async () => {
    process.env.LLM_PROVIDER = "gemini";
    process.env.GEMINI_API_KEY = "k";
    process.env.LLM_MODEL = "gemini-flash";
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: "Hello" }] }, finishReason: "STOP" }], usageMetadata: { promptTokenCount: 7, candidatesTokenCount: 2 } })));
    vi.stubGlobal("fetch", fetchMock);
    const r = await getLLM().complete({ system: "s", messages: [{ role: "user", content: "hi" }] });
    expect(r).toMatchObject({ text: "Hello", inputTokens: 7, outputTokens: 2 });
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toContain("/models/gemini-flash:generateContent");
    expect((init.headers as Record<string, string>)["x-goog-api-key"]).toBe("k");
    expect(JSON.parse(String(init.body)).systemInstruction).toEqual({ parts: [{ text: "s" }] });
  });

  it("turns function calls into tool calls and answers them by name", async () => {
    process.env.LLM_PROVIDER = "gemini";
    process.env.GEMINI_API_KEY = "k";
    process.env.LLM_MODEL = "m";
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ candidates: [{ content: { parts: [{ functionCall: { name: "get_weak_topics", args: {} }, thoughtSignature: "SIG" }] }, finishReason: "STOP" }] })));
    vi.stubGlobal("fetch", fetchMock);
    const llm = getLLM();
    const r = await llm.completeWithTools!({ messages: [{ role: "user", text: "go" }], tools: [{ name: "get_weak_topics", description: "d", inputSchema: { type: "object" } }] });
    expect(r.stopReason).toBe("tool_use");
    expect(r.toolCalls[0].name).toBe("get_weak_topics");
    await llm.completeWithTools!({
      messages: [{ role: "user", text: "go" }, { role: "assistant", calls: r.toolCalls }, { role: "user", results: [{ toolCallId: r.toolCalls[0].id, content: "[]" }] }],
      tools: [{ name: "get_weak_topics", description: "d", inputSchema: { type: "object" } }],
    });
    const body = JSON.parse(String((fetchMock.mock.calls[1] as unknown as [string, RequestInit])[1].body));
    expect(body.contents[1].parts[0]).toEqual({ functionCall: { name: "get_weak_topics", args: {} }, thoughtSignature: "SIG" });
    expect(body.contents[2].parts[0]).toEqual({ functionResponse: { name: "get_weak_topics", response: { content: "[]" } } });
  });
});

describe("withFallback", () => {
  const ok = (text: string) => ({ complete: async () => ({ text, model: "m", inputTokens: 0, outputTokens: 0 }) });
  const failing = (msg: string) => ({ complete: async () => { throw new Error(msg); } });
  it("uses the fallback only when the first model is busy", async () => {
    expect((await withFallback(failing("LLM request failed: 503 high demand"), ok("b"), "k1").complete({ messages: [] })).text).toBe("b");
    expect((await withFallback(ok("a"), ok("b"), "k2").complete({ messages: [] })).text).toBe("a");
    await expect(withFallback(failing("LLM request failed: 400 bad"), ok("b"), "k3").complete({ messages: [] })).rejects.toThrow("400");
  });
  it("skips a busy model for 5 minutes, then tries it again", async () => {
    let t = 0;
    let calls = 0;
    const flaky = { complete: async () => { calls++; throw new Error("LLM request failed: 503 busy"); } };
    const llm = withFallback(flaky, ok("b"), "k4", () => t);
    await llm.complete({ messages: [] });
    await llm.complete({ messages: [] });
    expect(calls).toBe(1);
    t = 5 * 60_000 + 1;
    await llm.complete({ messages: [] });
    expect(calls).toBe(2);
  });
  it("gives the first model only a short time", async () => {
    let seen: number | undefined;
    await withFallback({ complete: async (r) => ((seen = r.timeoutMs), { text: "a", model: "m", inputTokens: 0, outputTokens: 0 }) }, ok("b"), "k5").complete({ messages: [] });
    expect(seen).toBe(15_000);
  });
  it("knows busy errors", () => {
    expect(isOverloaded(new Error("LLM request failed: 429 quota"))).toBe(true);
    expect(isOverloaded(new Error("LLM request failed: 400 bad"))).toBe(false);
  });
});


describe("free models for the JEE solver", () => {
  it("uses Gemini only when Google says the project is on the free tier", async () => {
    const { saysFreeTier } = await import("./llm");
    expect(saysFreeTier(429, "Quota exceeded for metric: generate_content_free_tier_requests, limit: 0")).toBe(true);
    expect([saysFreeTier(200, "{}"), saysFreeTier(404, "not found"), saysFreeTier(429, "spend limit")]).toEqual([false, false, false]);
  });
  it("best model solves, another one checks", async () => {
    const { freePictureOrder, FREE_PICTURE_MODELS } = await import("./llm");
    expect(freePictureOrder({ gemini: true, openRouter: false })[0]).toBe("gemini-helium");
    const check = freePictureOrder({ gemini: true, openRouter: true, check: true, not: "gemini-3.5-flash-lite" });
    expect(check).not.toContain("gemini-3.5-flash-lite");
    expect(check[0]).toBe(FREE_PICTURE_MODELS[0]);
    expect(freePictureOrder({ gemini: false, openRouter: true })).toEqual(FREE_PICTURE_MODELS);
  });
});
