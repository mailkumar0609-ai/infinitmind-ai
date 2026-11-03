import { describe, expect, it } from "vitest";
import type { LLMProvider, LLMToolRequest, LLMToolResponse, ToolCall } from "@/lib/llm";
import { runAgent, type AgentTool } from "./agentLoop";
import { createStudyTools, type StudyToolDeps } from "./studyTools";

/** A model that follows a script: each entry is one reply. Records every request it received. */
function scripted(replies: Partial<LLMToolResponse>[]): LLMProvider & { requests: LLMToolRequest[] } {
  const requests: LLMToolRequest[] = [];
  let i = 0;
  return {
    requests,
    async complete() {
      throw new Error("not used");
    },
    async completeWithTools(req) {
      requests.push(JSON.parse(JSON.stringify(req)));
      const r = replies[Math.min(i++, replies.length - 1)];
      return { text: "", toolCalls: [], stopReason: r.toolCalls?.length ? "tool_use" : "end", model: "stub", inputTokens: 100, outputTokens: 20, ...r };
    },
  };
}
const call = (id: string, name: string, input: unknown): ToolCall => ({ id, name, input });

const echo: AgentTool = {
  def: { name: "echo", description: "echo", inputSchema: { type: "object" } },
  async run(input) {
    return `got ${JSON.stringify(input)}`;
  },
};
const boom: AgentTool = {
  def: { name: "boom", description: "fails", inputSchema: { type: "object" } },
  async run() {
    throw new Error("it broke");
  },
};

describe("runAgent", () => {
  it("answers directly when the model needs no tool", async () => {
    const run = await runAgent({ llm: scripted([{ text: " Hello " }]), system: "s", task: "hi", tools: [echo] });
    expect(run).toMatchObject({ stop: "done", answer: "Hello", totalTokens: 120 });
    expect(run.steps).toHaveLength(1);
  });

  it("calls a tool, feeds the result back, then answers", async () => {
    const llm = scripted([{ toolCalls: [call("c1", "echo", { a: 1 })] }, { text: "Done." }]);
    const run = await runAgent({ llm, system: "s", task: "go", tools: [echo] });
    expect(run.stop).toBe("done");
    expect(run.answer).toBe("Done.");
    expect(run.steps[0].tools).toEqual([{ name: "echo", ok: true, ms: expect.any(Number) }]);
    const second = llm.requests[1].messages;
    expect(second.at(-1)).toEqual({ role: "user", results: [{ toolCallId: "c1", content: 'got {"a":1}' }] });
    expect(second.at(-2)).toMatchObject({ role: "assistant", calls: [{ id: "c1", name: "echo" }] });
  });

  it("turns a tool error and an unknown tool into results the model reads", async () => {
    const llm = scripted([{ toolCalls: [call("a", "boom", {}), call("b", "delete_everything", {})] }, { text: "ok" }]);
    const run = await runAgent({ llm, system: "s", task: "go", tools: [boom] });
    expect(run.stop).toBe("done");
    const results = (llm.requests[1].messages.at(-1) as { results: { content: string; isError?: boolean }[] }).results;
    expect(results[0]).toMatchObject({ isError: true, content: "Error: it broke" });
    expect(results[1]).toMatchObject({ isError: true });
    expect(results[1].content).toContain("Unknown tool");
    expect(run.steps[0].tools.map((t) => t.name)).toEqual(["boom", "(unknown)"]);
  });

  it("stops at the step limit", async () => {
    const llm = scripted([{ toolCalls: [call("x", "echo", {})] }]);
    const run = await runAgent({ llm, system: "s", task: "go", tools: [echo], limits: { maxSteps: 3, maxToolCalls: 99 } });
    expect(run.stop).toBe("max_steps");
    expect(run.steps).toHaveLength(3);
  });

  it("stops at the tool-call limit", async () => {
    const llm = scripted([{ toolCalls: [call("1", "echo", {}), call("2", "echo", {}), call("3", "echo", {})] }]);
    const run = await runAgent({ llm, system: "s", task: "go", tools: [echo], limits: { maxToolCalls: 2 } });
    expect(run.stop).toBe("tool_budget");
  });

  it("stops at the token budget", async () => {
    const llm = scripted([{ toolCalls: [call("x", "echo", {})], inputTokens: 900, outputTokens: 200 }]);
    const run = await runAgent({ llm, system: "s", task: "go", tools: [echo], limits: { maxTokens: 1000 } });
    expect(run.stop).toBe("token_budget");
    expect(run.steps).toHaveLength(1);
  });

  it("stops at the time limit", async () => {
    let t = 0;
    const llm = scripted([{ toolCalls: [call("x", "echo", {})] }]);
    const run = await runAgent({ llm, system: "s", task: "go", tools: [echo], limits: { timeoutMs: 100 }, now: () => (t += 60) });
    expect(run.stop).toBe("timeout");
  });

  it("does not treat a reply cut off by the token limit as an answer", async () => {
    const run = await runAgent({ llm: scripted([{ text: "half a sent", stopReason: "max_tokens" }]), system: "s", task: "go", tools: [] });
    expect(run).toMatchObject({ stop: "token_budget", answer: "" });
  });

  it("cuts a long tool result", async () => {
    const big: AgentTool = { def: { name: "big", description: "", inputSchema: { type: "object" } }, run: async () => "x".repeat(500) };
    const llm = scripted([{ toolCalls: [call("b", "big", {})] }, { text: "ok" }]);
    await runAgent({ llm, system: "s", task: "go", tools: [big], limits: { maxToolChars: 100 } });
    const content = (llm.requests[1].messages.at(-1) as { results: { content: string }[] }).results[0].content;
    expect(content.length).toBeLessThan(160);
    expect(content).toContain("[cut: 400 more characters]");
  });

  it("reports a provider that cannot use tools, and a model that errors", async () => {
    const plain: LLMProvider = { complete: async () => ({ text: "", model: "m", inputTokens: 0, outputTokens: 0 }) };
    expect((await runAgent({ llm: plain, system: "s", task: "go", tools: [] })).stop).toBe("no_tool_support");
    const failing: LLMProvider = { complete: async () => { throw new Error("x"); }, completeWithTools: async () => { throw new Error("down"); } };
    expect((await runAgent({ llm: failing, system: "s", task: "go", tools: [] })).stop).toBe("error");
  });
});

describe("study tools", () => {
  const deps = (): StudyToolDeps & { built: { ids: string[]; count: number }[] } => {
    const built: { ids: string[]; count: number }[] = [];
    return {
      built,
      weakTopics: async () => [{ chapterId: "phy-ray-optics", name: "Ray Optics", accuracy: 0.25, seen: 8 }],
      chapters: async () => [
        { chapterId: "phy-ray-optics", nameEn: "Ray Optics and Optical Instruments", name: "Ray Optics and Optical Instruments", subject: "physics", available: 40 },
        { chapterId: "phy-wave-optics", nameEn: "Wave Optics", name: "Wave Optics", subject: "physics", available: 25 },
        { chapterId: "bio-molecular-basis", nameEn: "Molecular Basis of Inheritance", name: "Molecular Basis of Inheritance", subject: "botany", available: 60 },
        { chapterId: "phy-empty-optics", nameEn: "Empty Optics", name: "Empty Optics", subject: "physics", available: 0 },
      ],
      dueRevision: async () => ({ due: 4, nextDue: null }),
      examInfo: async () => ({ year: 2027, daysLeft: 180, dateIsEstimate: true }),
      buildTest: async (ids, count) => {
        built.push({ ids, count });
        return { ok: true, testId: "t-1", questions: count };
      },
    };
  };
  const find = (tools: AgentTool[], name: string) => tools.find((t) => t.def.name === name)!;

  it("builds a test only from chapters a tool showed in this run, and with an allowed size", async () => {
    const d = deps();
    const tools = createStudyTools(d);
    await expect(find(tools, "build_practice_test").run({ chapterIds: ["phy-ray-optics"], count: 15 })).rejects.toThrow(/Unknown chapter/);
    await find(tools, "get_weak_topics").run({});
    await expect(find(tools, "build_practice_test").run({ chapterIds: ["phy-ray-optics"], count: 12 })).rejects.toThrow(/count must be/);
    await expect(find(tools, "build_practice_test").run({ chapterIds: ["Bad Id!"], count: 15 })).rejects.toThrow();
    await expect(find(tools, "build_practice_test").run({ chapterIds: ["phy-ray-optics"], count: 15, extra: 1 })).rejects.toThrow();
    const out = JSON.parse(await find(tools, "build_practice_test").run({ chapterIds: ["phy-ray-optics", "phy-ray-optics"], count: 15 }));
    expect(out).toEqual({ ok: true, testId: "t-1", questions: 15 });
    expect(d.built).toEqual([{ ids: ["phy-ray-optics"], count: 15 }]);
  });

  it("each run has its own list of known chapters", async () => {
    const a = createStudyTools(deps());
    const b = createStudyTools(deps());
    await find(a, "get_weak_topics").run({});
    await expect(find(b, "build_practice_test").run({ chapterIds: ["phy-ray-optics"], count: 10 })).rejects.toThrow(/Unknown chapter/);
  });

  it("find_chapters matches the student's topic and makes those chapters buildable", async () => {
    const d = deps();
    const tools = createStudyTools(d);
    const out = JSON.parse(await find(tools, "find_chapters").run({ topic: "optics" }));
    expect(out.chapters.map((c: { chapterId: string }) => c.chapterId)).toEqual(["phy-ray-optics", "phy-wave-optics"]); // empty chapter left out
    await find(tools, "build_practice_test").run({ chapterIds: ["phy-wave-optics"], count: 15 });
    expect(d.built).toEqual([{ ids: ["phy-wave-optics"], count: 15 }]);
    expect(JSON.parse(await find(tools, "find_chapters").run({ topic: "genetics stuff" })).chapters).toEqual([]);
  });

  it("check_arithmetic calculates and compares", async () => {
    const t = find(createStudyTools(deps()), "check_arithmetic");
    expect(JSON.parse(await t.run({ expression: "3e8 / 1.5e8" }))).toEqual({ value: 2 });
    expect(JSON.parse(await t.run({ expression: "9.8 * 2", expected: 19.6 }))).toMatchObject({ matches: true });
    expect(JSON.parse(await t.run({ expression: "9.8 * 2", expected: 25 }))).toMatchObject({ matches: false });
    await expect(t.run({ expression: "process.exit()" })).rejects.toThrow();
  });

  it("works end to end: a scripted model plans, builds a test and answers", async () => {
    const d = deps();
    const llm = scripted([
      { toolCalls: [call("1", "get_weak_topics", {})] },
      { toolCalls: [call("2", "build_practice_test", { chapterIds: ["phy-ray-optics"], count: 15 })] },
      { text: "I made a 15-question Ray Optics test for you." },
    ]);
    const run = await runAgent({ llm, system: "coach", task: "I have 1 hour and I'm weak in optics", tools: createStudyTools(d) });
    expect(run.stop).toBe("done");
    expect(run.answer).toContain("Ray Optics");
    expect(d.built).toHaveLength(1);
    expect(run.steps.map((s) => s.tools.map((t) => t.name))).toEqual([["get_weak_topics"], ["build_practice_test"], []]);
  });
});
