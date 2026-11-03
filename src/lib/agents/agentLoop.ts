import type { LLMProvider, ToolCall, ToolDef, ToolMessage, ToolResult } from "@/lib/llm";

/**
 * The agent loop: the model plans, asks for a tool, reads the result, and continues until it answers or a limit is
 * hit. Everything the model can do is an entry in `tools`; anything else is refused. Every run is bounded by steps,
 * tokens and time, and a tool that throws becomes an error the model reads, never a crash. No student data is logged
 * here: the trace holds tool names and timings only.
 */

export interface AgentTool {
  def: ToolDef;
  /** Checks and runs the tool. Throw an Error with a short plain message when the arguments are wrong. */
  run(input: unknown): Promise<string>;
}

export interface AgentLimits {
  /** Model calls in one run. */
  maxSteps: number;
  /** Input plus output tokens across the whole run. */
  maxTokens: number;
  /** Wall-clock time for the whole run. */
  timeoutMs: number;
  /** A tool result longer than this is cut, so one tool cannot flood the model. */
  maxToolChars: number;
  /** Tool calls the model may make in total. */
  maxToolCalls: number;
}

export const DEFAULT_LIMITS: AgentLimits = { maxSteps: 6, maxTokens: 20_000, timeoutMs: 45_000, maxToolChars: 4_000, maxToolCalls: 8 };

export type AgentStop = "done" | "max_steps" | "token_budget" | "timeout" | "tool_budget" | "no_tool_support" | "error";

export interface AgentStep {
  tools: { name: string; ok: boolean; ms: number }[];
  inputTokens: number;
  outputTokens: number;
}

export interface AgentRun {
  stop: AgentStop;
  /** The model's final answer; empty when it did not finish. */
  answer: string;
  steps: AgentStep[];
  totalTokens: number;
}

export interface AgentInput {
  llm: LLMProvider;
  system: string;
  /** What the student or the job asks for. */
  task: string;
  tools: AgentTool[];
  limits?: Partial<AgentLimits>;
  /** For tests: a clock. */
  now?: () => number;
  /** Lets a caller (a test) stop the run. */
  signal?: AbortSignal;
}

function cut(text: string, max: number): string {
  return text.length <= max ? text : `${text.slice(0, max)}\n[cut: ${text.length - max} more characters]`;
}

async function runTool(tool: AgentTool | undefined, call: ToolCall, maxChars: number, now: () => number): Promise<{ result: ToolResult; ok: boolean; ms: number }> {
  const started = now();
  if (!tool) {
    return { result: { toolCallId: call.id, content: `Unknown tool "${call.name}". Use only the tools you were given.`, isError: true }, ok: false, ms: 0 };
  }
  try {
    const out = await tool.run(call.input);
    return { result: { toolCallId: call.id, content: cut(out, maxChars) }, ok: true, ms: now() - started };
  } catch (e) {
    const msg = e instanceof Error ? e.message : "The tool failed";
    return { result: { toolCallId: call.id, content: cut(`Error: ${msg}`, maxChars), isError: true }, ok: false, ms: now() - started };
  }
}

export async function runAgent(input: AgentInput): Promise<AgentRun> {
  const limits = { ...DEFAULT_LIMITS, ...input.limits };
  const now = input.now ?? Date.now;
  const llm = input.llm;
  const run: AgentRun = { stop: "done", answer: "", steps: [], totalTokens: 0 };
  if (!llm.completeWithTools) return { ...run, stop: "no_tool_support" };

  const byName = new Map(input.tools.map((t) => [t.def.name, t]));
  const defs = input.tools.map((t) => t.def);
  const messages: ToolMessage[] = [{ role: "user", text: input.task }];
  const started = now();
  let toolCalls = 0;

  for (let step = 0; step < limits.maxSteps; step++) {
    if (input.signal?.aborted || now() - started >= limits.timeoutMs) return { ...run, stop: "timeout" };
    if (run.totalTokens >= limits.maxTokens) return { ...run, stop: "token_budget" };

    let res;
    try {
      res = await llm.completeWithTools({ system: input.system, messages, tools: defs, maxTokens: 1024, temperature: 0.2 });
    } catch {
      return { ...run, stop: "error" };
    }
    run.totalTokens += res.inputTokens + res.outputTokens;
    const record: AgentStep = { tools: [], inputTokens: res.inputTokens, outputTokens: res.outputTokens };
    run.steps.push(record);

    if (res.toolCalls.length === 0) {
      // A reply cut off by the token limit is not a finished answer.
      return res.stopReason === "max_tokens" ? { ...run, stop: "token_budget" } : { ...run, stop: "done", answer: res.text.trim() };
    }

    messages.push({ role: "assistant", text: res.text || undefined, calls: res.toolCalls });
    const results: ToolResult[] = [];
    for (const call of res.toolCalls) {
      if (toolCalls >= limits.maxToolCalls) return { ...run, stop: "tool_budget" };
      toolCalls++;
      const out = await runTool(byName.get(call.name), call, limits.maxToolChars, now);
      record.tools.push({ name: byName.has(call.name) ? call.name : "(unknown)", ok: out.ok, ms: out.ms });
      results.push(out.result);
    }
    messages.push({ role: "user", results });
  }
  return { ...run, stop: "max_steps" };
}
