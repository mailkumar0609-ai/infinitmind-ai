import { afterEach, describe, expect, it } from "vitest";
import { fastModel, withModel, type LLMProvider, type LLMRequest } from "./llm";
import { answerDoubt } from "./agents/tutor";

const env = { ...process.env };
afterEach(() => {
  process.env = { ...env };
});

describe("model split", () => {
  it("picks the fast model from LLM_FAST_MODEL, then LLM_CHECK_MODEL", () => {
    delete process.env.LLM_FAST_MODEL;
    delete process.env.LLM_CHECK_MODEL;
    expect(fastModel()).toBeUndefined();
    process.env.LLM_CHECK_MODEL = "check";
    expect(fastModel()).toBe("check");
    process.env.LLM_FAST_MODEL = "fast";
    expect(fastModel()).toBe("fast");
  });
  it("sends calls to the given model unless the call names one", async () => {
    const seen: (string | undefined)[] = [];
    const inner: LLMProvider = { complete: async (r: LLMRequest) => (seen.push(r.model), { text: "", model: "x", inputTokens: 0, outputTokens: 0 }) };
    const req = { system: "", messages: [], maxTokens: 1 } as unknown as LLMRequest;
    await withModel(inner, "fast").complete(req);
    await withModel(inner, "fast").complete({ ...req, model: "own" });
    await withModel(inner, undefined).complete(req);
    expect(seen).toEqual(["fast", "own", undefined]);
  });
  it("tutor rewrites the query with queryLlm and answers with llm", async () => {
    const calls: string[] = [];
    const mk = (name: string, text: string): LLMProvider => ({ complete: async () => (calls.push(name), { text, model: name, inputTokens: 0, outputTokens: 0 }) });
    await answerDoubt("why do stomata close at noon", "en", { llm: mk("main", "NOT_IN_SOURCES"), queryLlm: mk("fast", "stomata closing noon"), retrieve: async () => [{ id: "c1", chapterId: "bio11-ch11", heading: "h", content: "Stomata close." }] });
    expect(calls).toEqual(["fast", "main"]);
  });
});

it("free mode: a question with a picture goes only to models that can read pictures", async () => {
  const { freeModelChain } = await import("./llm");
  const asked: string[] = [];
  const inner = { complete: async (r: { model?: string }) => { asked.push(r.model!); throw new Error("LLM request failed: 503 busy"); } };
  const chain = freeModelChain(inner as never, ["google/gemma-4-31b-it:free", "text/only:free", "nvidia/nemotron-3.5-super-vl:free"], () => 1e15);
  const ask = (images?: unknown[]) => chain.complete({ system: "", maxTokens: 10, messages: [{ role: "user", content: "x", images }] } as never).catch(() => undefined);
  await ask([{ mediaType: "image/webp", data: "" }]);
  expect(asked).toEqual(["google/gemma-4-31b-it:free", "nvidia/nemotron-3.5-super-vl:free"]);
});
