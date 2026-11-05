import { describe, expect, it } from "vitest";
import { anthropicTransport, bedrockTransport } from "./llm";

describe("Claude transports", () => {
  it("Anthropic: model in the body, x-api-key header", () => {
    const t = anthropicTransport("k");
    expect(t.url("m")).toBe("https://api.anthropic.com/v1/messages");
    expect(t.headers["x-api-key"]).toBe("k");
    expect(t.body("m", { max_tokens: 5 })).toEqual({ model: "m", max_tokens: 5 });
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
