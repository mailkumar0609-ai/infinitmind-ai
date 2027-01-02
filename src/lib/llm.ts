/**
 * The ONLY place the app talks to an LLM. Every agent calls `complete()` from here,
 * so switching provider (or to a self-hosted model later) is a change in one file.
 *
 * Server-side only: never import this from a client component (it reads secret keys).
 */

export interface LLMImage {
  mediaType: "image/jpeg" | "image/png" | "image/webp";
  /** base64, without the "data:" prefix */
  data: string;
}

export interface LLMMessage {
  role: "user" | "assistant";
  content: string;
  /** Pictures sent with a user message (the model must support images). */
  images?: LLMImage[];
}

/** The messages as the Anthropic API wants them: plain text, or image blocks followed by the text. */
export function toApiMessages(messages: LLMMessage[]): { role: string; content: unknown }[] {
  return messages.map((m) => ({
    role: m.role,
    content: m.images?.length
      ? [...m.images.map((i) => ({ type: "image", source: { type: "base64", media_type: i.mediaType, data: i.data } })), { type: "text", text: m.content }]
      : m.content,
  }));
}

export interface LLMRequest {
  system?: string;
  messages: LLMMessage[];
  maxTokens?: number;
  temperature?: number;
  /** Override the default model for this call (e.g. a cheaper model for tagging). */
  model?: string;
  /** Give up after this long (default 25 s); counts as "busy" (isOverloaded). */
  timeoutMs?: number;
  /** The reply must be one JSON object (providers that support it enforce valid JSON). */
  json?: boolean;
  /**
   * Skip the model's hidden reasoning for this call. Claude 5.x thinks before it writes and that thinking is billed as
   * output tokens (a ~900-token lesson cost ~4,000 output tokens). Use it for writing jobs whose result is checked
   * afterwards; keep thinking on for checks that must reason (a solver, a verifier).
   */
  noThinking?: boolean;
  /** Short reasoning instead of long (Gemini): for reading a finished text, where long thought only runs into the time limit. */
  lowEffort?: boolean;
}

export interface LLMResponse {
  text: string;
  model: string;
  inputTokens: number;
  outputTokens: number;
}

/** A tool the model may ask to use. `inputSchema` is JSON Schema for the arguments. */
export interface ToolDef {
  name: string;
  description: string;
  inputSchema: Record<string, unknown>;
}

export interface ToolCall {
  id: string;
  name: string;
  input: unknown;
  /** Provider data that must be sent back unchanged with this call (Gemini's thought signature). */
  signature?: string;
}

export interface ToolResult {
  toolCallId: string;
  /** Text the model reads. Errors are results too, with isError set. */
  content: string;
  isError?: boolean;
}

/** One turn of a tool conversation. A user turn is text or tool results; an assistant turn is text plus tool calls. */
export type ToolMessage =
  | { role: "user"; text?: string; results?: ToolResult[] }
  | { role: "assistant"; text?: string; calls?: ToolCall[] };

export interface LLMToolRequest {
  system?: string;
  messages: ToolMessage[];
  tools: ToolDef[];
  maxTokens?: number;
  temperature?: number;
  model?: string;
  timeoutMs?: number;
}

export const DEFAULT_LLM_TIMEOUT_MS = 25_000;

/** fetch with a time limit; a timeout becomes "LLM request failed: 504 timeout" so callers treat it as busy. */
async function timedFetch(url: string, init: RequestInit, timeoutMs = DEFAULT_LLM_TIMEOUT_MS): Promise<Response> {
  try {
    return await fetch(url, { ...init, signal: AbortSignal.timeout(timeoutMs) });
  } catch (e) {
    if (e instanceof Error && (e.name === "TimeoutError" || e.name === "AbortError")) throw new Error(`LLM request failed: 504 timeout after ${timeoutMs} ms`);
    throw e;
  }
}

export interface LLMToolResponse {
  text: string;
  toolCalls: ToolCall[];
  stopReason: "end" | "tool_use" | "max_tokens" | "other";
  model: string;
  inputTokens: number;
  outputTokens: number;
}

export interface LLMProvider {
  complete(req: LLMRequest): Promise<LLMResponse>;
  /** Tool use. Providers without it leave this out; the agent loop then refuses to start. */
  completeWithTools?(req: LLMToolRequest): Promise<LLMToolResponse>;
}

/** Where Claude is called: Anthropic's own API (default), OpenRouter (LLM_PROVIDER=openrouter) or Amazon Bedrock with a Bedrock API key (LLM_PROVIDER=bedrock). */
export interface ClaudeTransport {
  url(model: string): string;
  headers: Record<string, string>;
  /** Another time limit for slow models (free test mode); without it the request's own limit is used. */
  timeoutMs?(requested: number | undefined): number;
  /** The request body for this transport (Bedrock takes no "model" field and needs its own anthropic_version). */
  body(model: string, payload: Record<string, unknown>): Record<string, unknown>;
}

export function anthropicTransport(apiKey: string): ClaudeTransport {
  return {
    url: () => "https://api.anthropic.com/v1/messages",
    headers: { "content-type": "application/json", "x-api-key": apiKey, "anthropic-version": "2023-06-01" },
    body: (model, payload) => ({ model, ...payload }),
  };
}

/** Anthropic's model id → OpenRouter's: "claude-sonnet-5-5" → "anthropic/claude-sonnet-5.5". An OpenRouter id is kept. */
export function openRouterModel(model: string): string {
  if (model.includes("/")) return model;
  return `anthropic/${model.replace(/-\d{8}$/, "").replace(/-(\d+)-(\d+)$/, "-$1.$2")}`;
}

/**
 * Free test mode (OPENROUTER_TEST_MODEL, an id ending in ":free"): every call goes to that one free model, only the
 * accounts in OPENROUTER_TEST_EMAILS may use AI, and background jobs make no calls (except the solvers of official questions, llmBudget.ts FREE_BACKGROUND). For the founder's trials, never students.
 */
export function freeTestModel(env: Record<string, string | undefined> = process.env): string | undefined {
  return freeTestModels(env)[0];
}
/** All free models of test mode, in the order they are tried when one is busy (OPENROUTER_TEST_MODEL is a comma-separated list). */
export function freeTestModels(env: Record<string, string | undefined> = process.env): string[] {
  if (env.LLM_PROVIDER !== "openrouter") return [];
  return (env.OPENROUTER_TEST_MODEL ?? "").split(",").map((m) => m.trim()).filter((m) => m.endsWith(":free"));
}

/** Free OpenRouter models that can read a picture (checked 2027-01-02); a text-only one refuses, and a refusal uses up a request. */
export const FREE_PICTURE_MODELS = ["particle-ai/particle-1:free", "google/gemma-4-31b-it:free", "nvidia/nemotron-3.5-super-vl:free", "google/gemma-4-26b-a4b-it:free", "nvidia/nemotron-3-nano-omni-30b-a3b-reasoning:free"];
const readsPictures = (m: string) => onGoogle(m) || FREE_PICTURE_MODELS.includes(m);

/** Free models are shared by everyone and often full: a refused call goes to the next one, and a full one is left alone for a minute. */
export function freeModelChain(inner: LLMProvider, models: string[], now: () => number = Date.now): LLMProvider {
  async function run<R>(wanted: string | undefined, call: (model: string) => Promise<R>, pictures = false): Promise<R> {
    const first = wanted?.endsWith(":free") ? wanted : models[0];
    const all = [first, ...models.filter((m) => m !== first)];
    const order = pictures && all.some(readsPictures) ? all.filter(readsPictures) : all;
    const free = order.filter((m) => (busyUntil.get(m) ?? 0) <= now());
    let last: unknown;
    for (const m of free.length ? free : order) {
      try {
        return await call(m);
      } catch (e) {
        // busy, taken down, or not allowed by the account's privacy settings: another model may still answer
        if (!(e instanceof Error && /LLM request failed: (400|402|403|404|408|429|5\d\d)\b/.test(e.message))) throw e;
        last = e;
        busyUntil.set(m, now() + 60_000);
        console.info(`[llm] free model ${m} refused: ${e.message.slice(20, 200)}`);
      }
    }
    throw last;
  }
  return {
    complete: (req) => run(req.model, (model) => inner.complete({ ...req, model, noThinking: req.noThinking || /haiku/i.test(req.model ?? "") }), req.messages.some((m) => "images" in m && !!m.images?.length)),
    ...(inner.completeWithTools ? { completeWithTools: (req: LLMToolRequest) => run(req.model, (model) => inner.completeWithTools!({ ...req, model })) } : {}),
  };
}

/** Test mode only: a second, stronger but slow free model that solves tough maths too, as a tie-breaker. */
export function freeToughModel(env: Record<string, string | undefined> = process.env): string | undefined {
  const m = env.OPENROUTER_TEST_TOUGH_MODEL?.trim();
  return freeTestModel(env) && m?.endsWith(":free") ? m : undefined;
}

/**
 * Free models: the general one (Gemma) thinks only when told to, within a budget that fits its speed; any other
 * (GLM) always thinks and refuses the off switch. Only the founder's own account uses these (mayUseTestAi).
 */
function freeBody(target: string, payload: Record<string, unknown>, general: boolean): Record<string, unknown> {
  const { thinking, max_tokens, ...rest } = payload;
  delete rest.temperature;
  const max = Number(max_tokens ?? 1024);
  if (!general) return { model: target, ...rest, max_tokens: Math.max(max, 16_000), output_config: { effort: "high" }, provider: { data_collection: "deny" } };
  const off = (thinking as { type?: string } | undefined)?.type === "disabled";
  return off ? { model: target, ...rest, max_tokens: max, thinking } : { model: target, ...rest, max_tokens: Math.max(Math.min(max, 8000), 7000), thinking: { type: "enabled", budget_tokens: 3500 } };
}

/** Free-model requests left today on this OpenRouter account (resets 00:00 UTC; refused calls count too). Null: not known. */
export async function freeRequestsLeft(env: Record<string, string | undefined> = process.env): Promise<number | null> {
  try {
    const res = await fetch("https://openrouter.ai/api/v1/key", { headers: { authorization: `Bearer ${env.OPENROUTER_API_KEY?.trim()}` }, signal: AbortSignal.timeout(10_000), cache: "no-store" });
    return res.ok ? parseFreeLeft(await res.json()) : null;
  } catch {
    return null;
  }
}
export function parseFreeLeft(body: unknown): number | null {
  const d = (body as { data?: { free_model_daily_requests?: { limit?: unknown; used?: unknown; remaining?: unknown } } } | null)?.data?.free_model_daily_requests;
  if (typeof d?.remaining === "number") return d.remaining;
  return typeof d?.limit === "number" && typeof d.used === "number" ? Math.max(0, d.limit - d.used) : null;
}

export function mayUseTestAi(email: string | null | undefined, env: Record<string, string | undefined> = process.env): boolean {
  const list = (env.OPENROUTER_TEST_EMAILS ?? "").toLowerCase().split(",").map((e) => e.trim()).filter(Boolean);
  return Boolean(email && list.includes(email.toLowerCase()));
}

/** OpenRouter's Anthropic-format endpoint. Only providers that do not keep or train on prompts (students may be minors). */
export function openRouterTransport(apiKey: string, testModel?: string): ClaudeTransport {
  return {
    url: () => "https://openrouter.ai/api/v1/messages",
    headers: { "content-type": "application/json", authorization: `Bearer ${apiKey}`, "anthropic-version": "2023-06-01", "x-title": "InfiniteMind AI" },
    ...(testModel ? { timeoutMs: (ms: number | undefined) => ((ms ?? DEFAULT_LLM_TIMEOUT_MS) <= 10_000 ? 40_000 : 230_000) } : {}),
    body: (model, payload) => {
      if (!testModel) return { model: openRouterModel(model), ...payload, provider: { data_collection: "deny" } };
      const target = model.endsWith(":free") ? model : testModel;
      return freeBody(target, payload, !/\/glm-/.test(target));
    },
  };
}

/** Bedrock InvokeModel with a Bedrock API key (a bearer token, no AWS SDK). `model` is a Bedrock model or inference-profile id. */
export function bedrockTransport(token: string, region: string): ClaudeTransport {
  return {
    url: (model) => `https://bedrock-runtime.${region}.amazonaws.com/model/${encodeURIComponent(model)}/invoke`,
    headers: { "content-type": "application/json", accept: "application/json", authorization: `Bearer ${token}` },
    body: (_model, payload) => ({ anthropic_version: "bedrock-2023-05-31", ...payload }),
  };
}

/**
 * Newer Claude models (the 5 family and later: Opus/Sonnet/Haiku 5.x, Fable, Mythos) reject a temperature setting
 * ("`temperature` is deprecated for this model"); older ones still take it. Matches plain and Bedrock ids.
 */
export function noTemperature(model: string): boolean {
  return /claude-(?:(?:opus|sonnet|haiku)-(?:[5-9]|\d{2,})|fable|mythos)/i.test(model);
}
const sampling = (model: string, t: number | undefined) => (noTemperature(model) ? {} : { temperature: t ?? 0.2 });
/**
 * Haiku 5.x thinks before answering by default and the thinking counts toward max_tokens, so a short limit (checks,
 * tags) ends inside the thinking block with no text at all. These light jobs do not need it: thinking is switched off.
 */
/** Sonnet/Opus 5.x may think first and the thinking counts toward max_tokens: a small limit gets room for both. */
const roomToThink = (model: string, n: number, off = false) => (!off && noTemperature(model) && !/haiku/i.test(model) ? Math.max(n, 3000) : n);
const is5x = (model: string) => /(?:haiku|sonnet|opus)-(?:[5-9]|\d{2,})/i.test(model);
const thinkingOff = (model: string, off = false) => (/haiku-(?:[5-9]|\d{2,})/i.test(model) || (off && (is5x(model) || model.endsWith(":free"))) ? { thinking: { type: "disabled" } } : {});

class AnthropicProvider implements LLMProvider {
  constructor(
    private transport: ClaudeTransport,
    private defaultModel: string,
  ) {}

  async complete(req: LLMRequest): Promise<LLMResponse> {
    const model = req.model ?? this.defaultModel;
    const send = (off: boolean) =>
      timedFetch(this.transport.url(model), {
        method: "POST",
        headers: this.transport.headers,
        body: JSON.stringify(this.transport.body(model, {
          max_tokens: roomToThink(model, req.maxTokens ?? 1024, off),
          ...sampling(model, req.temperature),
          ...thinkingOff(model, off),
          system: req.system,
          messages: toApiMessages(req.messages),
        })),
      }, this.transport.timeoutMs?.(req.timeoutMs) ?? req.timeoutMs);
    let res = await send(!!req.noThinking);
    if (!res.ok && req.noThinking && res.status === 400) {
      // a model that does not accept the switch: ask again once with its default thinking
      const msg = await res.text();
      if (!/thinking/i.test(msg)) throw new Error(`LLM request failed: ${res.status} ${msg}`);
      console.warn(`[llm] ${model} refused thinking=disabled; retrying with default thinking: ${msg.slice(0, 160)}`);
      res = await send(false);
    }
    if (!res.ok) throw new Error(`LLM request failed: ${res.status} ${await res.text()}`);
    const data = (await res.json()) as {
      model?: string;
      stop_reason?: string;
      content: { type: string; text?: string }[];
      usage: { input_tokens: number; output_tokens: number };
    };
    const text = data.content.filter((c) => c.type === "text").map((c) => c.text ?? "").join("");
    // an empty reply is logged with its cause (stop reason, block kinds, tokens) so it can be diagnosed from the runtime logs
    if (!text.trim()) console.warn(`[llm] empty reply model=${data.model ?? model} stop=${data.stop_reason} blocks=${data.content.map((c) => c.type).join(",") || "none"} in=${data.usage.input_tokens} out=${data.usage.output_tokens} max=${req.maxTokens ?? 1024}`);
    return {
      text,
      model: data.model ?? model,
      inputTokens: data.usage.input_tokens,
      outputTokens: data.usage.output_tokens,
    };
  }

  async completeWithTools(req: LLMToolRequest): Promise<LLMToolResponse> {
    const messages = req.messages.map((m) => {
      if (m.role === "user") {
        const blocks: unknown[] = [];
        for (const r of m.results ?? []) blocks.push({ type: "tool_result", tool_use_id: r.toolCallId, content: r.content, is_error: r.isError === true });
        if (m.text) blocks.push({ type: "text", text: m.text });
        return { role: "user", content: blocks };
      }
      const blocks: unknown[] = [];
      if (m.text) blocks.push({ type: "text", text: m.text });
      for (const c of m.calls ?? []) blocks.push({ type: "tool_use", id: c.id, name: c.name, input: c.input });
      return { role: "assistant", content: blocks };
    });
    const model = req.model ?? this.defaultModel;
    const res = await timedFetch(this.transport.url(model), {
      method: "POST",
      headers: this.transport.headers,
      body: JSON.stringify(this.transport.body(model, {
        max_tokens: roomToThink(model, req.maxTokens ?? 1024),
        ...sampling(model, req.temperature),
        ...thinkingOff(model),
        system: req.system,
        messages,
        tools: req.tools.map((t) => ({ name: t.name, description: t.description, input_schema: t.inputSchema })),
      })),
    }, this.transport.timeoutMs?.(req.timeoutMs) ?? req.timeoutMs);
    if (!res.ok) throw new Error(`LLM request failed: ${res.status} ${await res.text()}`);
    const data = (await res.json()) as {
      model?: string;
      stop_reason: string;
      content: { type: string; text?: string; id?: string; name?: string; input?: unknown }[];
      usage: { input_tokens: number; output_tokens: number };
    };
    return {
      text: data.content.filter((c) => c.type === "text").map((c) => c.text ?? "").join(""),
      toolCalls: data.content.filter((c) => c.type === "tool_use").map((c) => ({ id: c.id ?? "", name: c.name ?? "", input: c.input })),
      stopReason: data.stop_reason === "tool_use" ? "tool_use" : data.stop_reason === "end_turn" ? "end" : data.stop_reason === "max_tokens" ? "max_tokens" : "other",
      model: data.model ?? model,
      inputTokens: data.usage.input_tokens,
      outputTokens: data.usage.output_tokens,
    };
  }
}

/** JSON Schema → the subset Gemini accepts: no additionalProperties, enums only on strings. Arguments are still checked by zod in each tool. */
export function geminiSchema(schema: unknown): unknown {
  if (Array.isArray(schema)) return schema.map(geminiSchema);
  if (!schema || typeof schema !== "object") return schema;
  const out: Record<string, unknown> = {};
  const s = schema as Record<string, unknown>;
  for (const [k, v] of Object.entries(s)) {
    if (k === "additionalProperties") continue;
    if (k === "enum" && s.type !== "string") continue;
    out[k] = k === "properties" && v && typeof v === "object" ? Object.fromEntries(Object.entries(v).map(([pk, pv]) => [pk, geminiSchema(pv)])) : geminiSchema(v);
  }
  return out;
}

/** Messages as Gemini wants them ("model" for the assistant; pictures as inline data before the text). */
export function toGeminiContents(messages: LLMMessage[]): { role: string; parts: unknown[] }[] {
  return messages.map((m) => ({
    role: m.role === "assistant" ? "model" : "user",
    parts: [...(m.images ?? []).map((i) => ({ inlineData: { mimeType: i.mediaType, data: i.data } })), { text: m.content }],
  }));
}

/** A tool-call id carries the tool name, because Gemini answers a function call by name. */
const geminiCallId = (i: number, name: string) => `g${i}:${name}`;
const nameOfCallId = (id: string) => id.slice(id.indexOf(":") + 1);

interface GeminiReply {
  candidates?: { content?: { parts?: { text?: string; thought?: boolean; thoughtSignature?: string; functionCall?: { name: string; args?: unknown; id?: string } }[] }; finishReason?: string }[];
  usageMetadata?: { promptTokenCount?: number; candidatesTokenCount?: number };
  modelVersion?: string;
}

/**
 * Gemini 2.5 models "think" before answering and those hidden tokens count against maxOutputTokens, so a caller asking
 * for a 60-token verdict could get an empty or cut-off reply. The caller's number is the size of the VISIBLE reply;
 * this adds room for thinking on top. Billing is by tokens actually used, so short answers stay cheap.
 */
export const GEMINI_THINKING_ROOM = 6000;
export const geminiOutputLimit = (visible: number | undefined) => (visible ?? 1024) + GEMINI_THINKING_ROOM;

/** Google Gemini (generativelanguage.googleapis.com). LLM_PROVIDER=gemini, GEMINI_API_KEY, LLM_MODEL (e.g. a Flash model). */
class GeminiProvider implements LLMProvider {
  constructor(
    private apiKey: string,
    private defaultModel: string,
  ) {}

  private async call(model: string, body: Record<string, unknown>, timeoutMs?: number): Promise<GeminiReply> {
    const res = await timedFetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-goog-api-key": this.apiKey },
      body: JSON.stringify(body),
    }, timeoutMs);
    if (!res.ok) throw new Error(`LLM request failed: ${res.status} ${await res.text()}`);
    return (await res.json()) as GeminiReply;
  }

  async complete(req: LLMRequest): Promise<LLMResponse> {
    const model = req.model ?? this.defaultModel;
    // Gemma on Google's service: rules go in front of the question, and JSON mode and thinking levels are not offered
    const gemma = model.startsWith("gemma-");
    const messages = gemma && req.system ? req.messages.map((m, i) => (i === 0 ? { ...m, content: `${req.system}\n\n---\n\n${m.content}` } : m)) : req.messages;
    const body = (low: boolean) => ({
      ...(req.system && !gemma ? { systemInstruction: { parts: [{ text: req.system }] } } : {}),
      contents: toGeminiContents(messages),
      generationConfig: {
        maxOutputTokens: geminiOutputLimit(req.maxTokens),
        temperature: req.temperature ?? 0.2,
        ...(req.json && !gemma ? { responseMimeType: "application/json" } : {}),
        ...(low && !gemma ? { thinkingConfig: { thinkingLevel: "low" } } : {}),
      },
    });
    const data = await this.call(model, body(!!req.lowEffort), req.timeoutMs).catch((e: Error) => {
      // a model without this setting: ask again the normal way
      if (req.lowEffort && /failed: 400/.test(e.message) && /thinking/i.test(e.message)) return this.call(model, body(false), req.timeoutMs);
      throw e;
    });
    const parts = data.candidates?.[0]?.content?.parts ?? [];
    return {
      text: parts.filter((p) => !p.thought).map((p) => p.text ?? "").join(""),
      model: data.modelVersion ?? model,
      inputTokens: data.usageMetadata?.promptTokenCount ?? 0,
      outputTokens: data.usageMetadata?.candidatesTokenCount ?? 0,
    };
  }

  async completeWithTools(req: LLMToolRequest): Promise<LLMToolResponse> {
    const model = req.model ?? this.defaultModel;
    const contents = req.messages.map((m) => {
      if (m.role === "user") {
        const parts: unknown[] = (m.results ?? []).map((r) => ({
          functionResponse: { name: nameOfCallId(r.toolCallId), response: r.isError ? { error: r.content } : { content: r.content } },
        }));
        if (m.text) parts.push({ text: m.text });
        return { role: "user", parts };
      }
      const parts: unknown[] = [];
      if (m.text) parts.push({ text: m.text });
      for (const c of m.calls ?? []) parts.push({ functionCall: { name: c.name, args: c.input ?? {} }, ...(c.signature ? { thoughtSignature: c.signature } : {}) });
      return { role: "model", parts };
    });
    const data = await this.call(model, {
      ...(req.system ? { systemInstruction: { parts: [{ text: req.system }] } } : {}),
      contents,
      tools: [{ functionDeclarations: req.tools.map((t) => ({ name: t.name, description: t.description, parameters: geminiSchema(t.inputSchema) })) }],
      generationConfig: { maxOutputTokens: geminiOutputLimit(req.maxTokens), temperature: req.temperature ?? 0.2 },
    }, req.timeoutMs);
    const cand = data.candidates?.[0];
    const parts = cand?.content?.parts ?? [];
    const toolCalls = parts
      .filter((p) => p.functionCall)
      .map((p, i) => ({ id: geminiCallId(i, p.functionCall!.name), name: p.functionCall!.name, input: p.functionCall!.args ?? {}, ...(p.thoughtSignature ? { signature: p.thoughtSignature } : {}) }));
    return {
      text: parts.filter((p) => !p.thought).map((p) => p.text ?? "").join(""),
      toolCalls,
      stopReason: toolCalls.length ? "tool_use" : cand?.finishReason === "STOP" ? "end" : cand?.finishReason === "MAX_TOKENS" ? "max_tokens" : "other",
      model: data.modelVersion ?? model,
      inputTokens: data.usageMetadata?.promptTokenCount ?? 0,
      outputTokens: data.usageMetadata?.candidatesTokenCount ?? 0,
    };
  }
}

/**
 * Google's free tier (limits per model and day, reset at midnight Pacific; 2027-01: 20 a day for each strong model, about
 * 500 for Flash-Lite). Google may use free-tier prompts to improve its products: official questions only, never a student's data.
 */
export const GEMINI_FREE_STRONG = ["gemini-helium", "gemini-3.6-flash", "gemini-3.8-flash", "gemini-3-flash-preview", "gemini-4-hydrogen", "gemini-3.7-flash", "gemini-3.5-flash"];
export const GEMINI_FREE_LIGHT = "gemini-3.5-flash-lite";
/** A second light model with an allowance of its own (checked 2027-01-02). */
export const GEMINI_FREE_LIGHT2 = "gemini-3.1-flash-lite";
/** Google's open models on the same key, from another family than Gemini: they read what a Gemini model wrote. */
export const GEMMA_FREE = ["gemma-4-31b-it", "gemma-4-26b-a4b-it"];
function onGoogle(m: string): boolean {
  return m.startsWith("gemini-") || GEMMA_FREE.includes(m);
}
/** Not on the free tier: a free project is refused, a project with billing is answered (and would pay for everything). */
const GEMINI_PAID_ONLY = "gemini-4-neon";

/** True only when Google itself says that this key's project is on the free tier. Any doubt means no Gemini, so it can never run up a bill. */
export async function geminiKeyIsFree(key = process.env.GEMINI_API_KEY?.trim()): Promise<{ free: boolean; why: string }> {
  if (!key) return { free: false, why: "no GEMINI_API_KEY" };
  try {
    const res = await timedFetch(`https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_PAID_ONLY}:generateContent`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-goog-api-key": key },
      body: JSON.stringify({ contents: [{ role: "user", parts: [{ text: "1" }] }], generationConfig: { maxOutputTokens: 1 } }),
    }, 15_000);
    const text = await res.text();
    return saysFreeTier(res.status, text) ? { free: true, why: "" } : { free: false, why: `${res.status} ${text.replace(/\s+/g, " ").slice(0, 200)}` };
  } catch (e) {
    return { free: false, why: (e as Error).message.slice(0, 200) };
  }
}
export const saysFreeTier = (status: number, text: string) => status === 429 && /free[_ -]?tier/i.test(text);

/** Free models in the given order, Google and OpenRouter mixed (agent/freeSolutionsServer.ts). */
export function freePictureLLM(order: string[]): LLMProvider {
  const google = new GeminiProvider(process.env.GEMINI_API_KEY?.trim() ?? "", GEMINI_FREE_LIGHT);
  const open = new AnthropicProvider(openRouterTransport(process.env.OPENROUTER_API_KEY?.trim() ?? "", FREE_PICTURE_MODELS[0]), FREE_PICTURE_MODELS[0]);
  const inner: LLMProvider = {
    complete: async (req) => ({ ...(await (req.model && onGoogle(req.model) ? google : open).complete({ ...req, timeoutMs: req.timeoutMs ?? 90_000 })), model: req.model! }),
  };
  return freeModelChain(inner, order);
}

/**
 * Keeps one background run inside its 300 seconds: no new call after `startBy` ms, and no model gets longer than `each` ms.
 * The message reads like a busy service, so the job ends cleanly, keeps what it has and goes on next time.
 */
export function withinRun(llm: LLMProvider, startBy: number, each: number, now: () => number = Date.now): LLMProvider {
  const end = now() + startBy;
  return {
    complete: (req) => (now() > end ? Promise.reject(new Error("LLM request failed: 503 this run's time is used")) : llm.complete({ ...req, timeoutMs: Math.min(req.timeoutMs ?? each, each) })),
  };
}

export function getLLM(): LLMProvider {
  const provider = process.env.LLM_PROVIDER ?? "anthropic";
  if (provider === "anthropic") {
    const key = process.env.ANTHROPIC_API_KEY;
    const model = process.env.LLM_MODEL;
    if (!key) throw new Error("ANTHROPIC_API_KEY is not set");
    if (!model) throw new Error("LLM_MODEL is not set");
    return new AnthropicProvider(anthropicTransport(key), model);
  }
  if (provider === "openrouter") {
    const key = process.env.OPENROUTER_API_KEY?.trim();
    const model = process.env.LLM_MODEL;
    if (!key) throw new Error("OPENROUTER_API_KEY is not set");
    if (!model) throw new Error("LLM_MODEL is not set");
    const claude = new AnthropicProvider(openRouterTransport(key, freeTestModel()), model);
    const tough = freeToughModel();
    return freeTestModel() ? freeModelChain(claude, [...freeTestModels(), ...(tough ? [tough] : [])]) : claude;
  }
  if (provider === "bedrock") {
    // Bedrock API key (AWS console → Bedrock → API keys). LLM_MODEL = a Bedrock model or inference-profile id.
    const token = process.env.AWS_BEARER_TOKEN_BEDROCK;
    const model = process.env.LLM_MODEL;
    if (!token) throw new Error("AWS_BEARER_TOKEN_BEDROCK is not set");
    if (!model) throw new Error("LLM_MODEL is not set");
    return new AnthropicProvider(bedrockTransport(token, process.env.AWS_REGION || "ap-southeast-2"), model);
  }
  if (provider === "gemini") {
    const key = process.env.GEMINI_API_KEY;
    const model = process.env.LLM_MODEL;
    if (!key) throw new Error("GEMINI_API_KEY is not set");
    if (!model) throw new Error("LLM_MODEL is not set");
    return new GeminiProvider(key, model);
  }
  throw new Error(`Unknown LLM_PROVIDER "${provider}"`);
}

/**
 * The cheaper model for light jobs: second checks of explanations, the tutor's search-query rewrite and the study
 * planner. LLM_FAST_MODEL, else LLM_CHECK_MODEL, else LLM_MODEL. Answers students read and the strict question gate
 * keep the main model (LLM_MODEL).
 */
export function fastModel(): string | undefined {
  return process.env.LLM_FAST_MODEL?.trim() || process.env.LLM_CHECK_MODEL?.trim() || undefined;
}

/** True for a provider error that means "busy, try later" (rate limit or overload), not a bug. */
export function isOverloaded(e: unknown): boolean {
  return e instanceof Error && /LLM request failed: (429|500|502|503|504|529)\b/.test(e.message);
}

/** When a model was last busy (per server instance), so it is skipped for a while instead of waited on again. */
const busyUntil = new Map<string, number>();
export const FALLBACK_SKIP_MS = 5 * 60_000;
export const PRIMARY_TIMEOUT_MS = 15_000;

/**
 * `primary`, and when it is busy (isOverloaded: rate limit, overload, or no answer within PRIMARY_TIMEOUT_MS) the same
 * call on `fallback`. After a busy answer, `primary` is skipped for FALLBACK_SKIP_MS, so students do not wait on it again.
 */
export function withFallback(primary: LLMProvider, fallback: LLMProvider, key = "primary", now: () => number = Date.now): LLMProvider {
  return {
    async complete(req) {
      if ((busyUntil.get(key) ?? 0) > now()) return fallback.complete(req);
      try {
        return await primary.complete({ ...req, timeoutMs: Math.min(req.timeoutMs ?? PRIMARY_TIMEOUT_MS, PRIMARY_TIMEOUT_MS) });
      } catch (e) {
        if (!isOverloaded(e)) throw e;
        busyUntil.set(key, now() + FALLBACK_SKIP_MS);
        return fallback.complete(req);
      }
    },
  };
}

/** `inner` with every call sent to `model` (when given). */
export function withModel(inner: LLMProvider, model: string | undefined): LLMProvider {
  return model ? { complete: (req) => inner.complete({ ...req, model: req.model ?? model }) } : inner;
}

/**
 * Text embeddings for meaning-based NCERT search (384 numbers per text, Supabase's built-in gte-small model, served
 * by the Edge Function `embed`; supabase/functions/embed). English only: Hindi text is translated first by the caller.
 * Returns null when the service is not configured or does not answer within `timeoutMs`; callers then fall back to
 * keyword search, so search never breaks because of embeddings.
 */
export async function embedTexts(texts: string[], timeoutMs = 8000): Promise<number[][] | null> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const clean = texts.map((t) => t.trim()).filter(Boolean).slice(0, 4);
  if (!url || !key || clean.length === 0) return null;
  try {
    const res = await fetch(`${url}/functions/v1/embed`, {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${key}` },
      body: JSON.stringify({ texts: clean }),
      signal: AbortSignal.timeout(timeoutMs),
      cache: "no-store",
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { embeddings?: unknown };
    const out = data.embeddings;
    if (!Array.isArray(out) || out.length !== clean.length) return null;
    return out.every((v) => Array.isArray(v) && v.length === 384 && v.every((x) => typeof x === "number")) ? (out as number[][]) : null;
  } catch {
    return null;
  }
}

/** True when an LLM provider is configured (the doubt tutor, explanations and the study agent need one). */
export function llmConfigured(): boolean {
  const provider = process.env.LLM_PROVIDER ?? "anthropic";
  const key = provider === "anthropic" ? process.env.ANTHROPIC_API_KEY : provider === "openrouter" ? process.env.OPENROUTER_API_KEY?.trim() : provider === "gemini" ? process.env.GEMINI_API_KEY : provider === "bedrock" ? process.env.AWS_BEARER_TOKEN_BEDROCK : undefined;
  return Boolean(key && process.env.LLM_MODEL);
}
