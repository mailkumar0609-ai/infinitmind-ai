/**
 * The ONLY place the app talks to an LLM. Every agent calls `complete()` from here,
 * so switching provider (or to a self-hosted model later) is a change in one file.
 *
 * Server-side only: never import this from a client component (it reads secret keys).
 */

export interface LLMMessage {
  role: "user" | "assistant";
  content: string;
}

export interface LLMRequest {
  system?: string;
  messages: LLMMessage[];
  maxTokens?: number;
  temperature?: number;
  /** Override the default model for this call (e.g. a cheaper model for tagging). */
  model?: string;
}

export interface LLMResponse {
  text: string;
  model: string;
  inputTokens: number;
  outputTokens: number;
}

export interface LLMProvider {
  complete(req: LLMRequest): Promise<LLMResponse>;
}

class AnthropicProvider implements LLMProvider {
  constructor(
    private apiKey: string,
    private defaultModel: string,
  ) {}

  async complete(req: LLMRequest): Promise<LLMResponse> {
    const res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-api-key": this.apiKey,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify({
        model: req.model ?? this.defaultModel,
        max_tokens: req.maxTokens ?? 1024,
        temperature: req.temperature ?? 0.2,
        system: req.system,
        messages: req.messages,
      }),
    });
    if (!res.ok) throw new Error(`LLM request failed: ${res.status} ${await res.text()}`);
    const data = (await res.json()) as {
      model: string;
      content: { type: string; text?: string }[];
      usage: { input_tokens: number; output_tokens: number };
    };
    return {
      text: data.content.filter((c) => c.type === "text").map((c) => c.text ?? "").join(""),
      model: data.model,
      inputTokens: data.usage.input_tokens,
      outputTokens: data.usage.output_tokens,
    };
  }
}

export function getLLM(): LLMProvider {
  const provider = process.env.LLM_PROVIDER ?? "anthropic";
  if (provider === "anthropic") {
    const key = process.env.ANTHROPIC_API_KEY;
    const model = process.env.LLM_MODEL;
    if (!key) throw new Error("ANTHROPIC_API_KEY is not set");
    if (!model) throw new Error("LLM_MODEL is not set");
    return new AnthropicProvider(key, model);
  }
  throw new Error(`Unknown LLM_PROVIDER "${provider}"`);
}
