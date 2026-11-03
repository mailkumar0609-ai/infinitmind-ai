import { describe, expect, it } from "vitest";
import type { LLMProvider, LLMRequest } from "@/lib/llm";
import { decideOptions, judgeOptions } from "./optionJudge";
import type { Transcription } from "./photoDoubt";
import type { Source } from "./grounded";

const src = (n: number): Source => ({ n, chunkId: `c${n}`, chapterId: "ch", heading: null, text: `passage ${n}` });
const sources = [src(1), src(2), src(3)];
const t = (options: [string, string][], question = "Which of the following is correct?"): Transcription => ({
  readable: true, science: true, kind: "theory", question, options: options.map(([label, text]) => ({ label, text })),
});
const plain = t([["A", "x"], ["B", "y"], ["C", "z"], ["D", "w"]]);
const reply = (o: object) => JSON.stringify(o);
const it4 = (v: string[], cite: number[][]) => v.map((verdict, i) => ({ id: `s${i + 1}`, text: `claim ${i + 1}`, verdict, cite: cite[i] }));
const own = [1, 2, 3, 4].map((i) => ({ label: "ABCD"[i - 1], includes: [`s${i}`] }));

describe("decideOptions", () => {
  it("picks the single option NCERT proves", () => {
    const r = decideOptions(reply({ asks: "true", items: it4(["false", "true", "unknown", "false"], [[1], [2], [], [3]]), options: own }), plain, sources)!;
    expect(r.picked).toBe("B");
    expect(r.pickedText).toBe("y");
  });
  it("NOT questions pick the false statement", () => {
    const r = decideOptions(reply({ asks: "false", items: it4(["true", "true", "false", "true"], [[1], [1], [2], [3]]), options: own }), plain, sources)!;
    expect(r.picked).toBe("C");
  });
  it("names no option when two statements are proved right", () => {
    const r = decideOptions(reply({ asks: "true", items: it4(["true", "true", "false", "false"], [[1], [2], [1], [1]]), options: own }), plain, sources)!;
    expect(r.picked).toBeNull();
  });
  it("a verdict with no valid citation counts as unknown", () => {
    const r = decideOptions(reply({ asks: "true", items: it4(["true", "unknown", "unknown", "unknown"], [[9], [], [], []]), options: own }), plain, sources);
    expect(r).toBeNull();
  });
  it("combination options: picks the option equal to the proved set", () => {
    const tc = t([["A", "I and II only"], ["B", "II and III only"], ["C", "I only"], ["D", "I, II and III"]]);
    const items = [
      { id: "s1", text: "I", verdict: "true", cite: [1] },
      { id: "s2", text: "II", verdict: "false", cite: [2] },
      { id: "s3", text: "III", verdict: "true", cite: [3] },
    ];
    const options = [{ label: "A", includes: ["s1", "s2"] }, { label: "B", includes: ["s2", "s3"] }, { label: "C", includes: ["s1"] }, { label: "D", includes: ["s1", "s2", "s3"] }];
    expect(decideOptions(reply({ asks: "true", items, options }), tc, sources)!.picked).toBeNull(); // {I,III} is not offered
    const ok = [...options.slice(0, 3), { label: "D", includes: ["s1", "s3"] }];
    expect(decideOptions(reply({ asks: "true", items, options: ok }), tc, sources)!.picked).toBe("D");
  });
  it("skips assertion-reason and broken replies", () => {
    expect(decideOptions('{"skip": true}', plain, sources)).toBeNull();
    expect(decideOptions("nope", plain, sources)).toBeNull();
  });
});

describe("judgeOptions", () => {
  const llm = (texts: string[]): LLMProvider => {
    let i = 0;
    return { complete: async (_r: LLMRequest) => ({ text: texts[Math.min(i++, texts.length - 1)], model: "m", inputTokens: 1, outputTokens: 1 }) };
  };
  const retrieve = async () => [{ id: "p1", chapterId: "ch", heading: null, content: "text" }];
  it("retrieves, judges and picks", async () => {
    const judge = llm([reply({ asks: "true", items: it4(["true", "false", "false", "false"], [[1], [1], [1], [1]]), options: own })]);
    const r = await judgeOptions(plain, "en", { llm: llm(["query"]), retrieve, judge });
    expect(r?.judged.picked).toBe("A");
  });
  it("returns null with no options or no passages", async () => {
    expect(await judgeOptions(t([]), "en", { llm: llm(["q"]), retrieve, judge: llm(["{}"]) })).toBeNull();
    expect(await judgeOptions(plain, "en", { llm: llm(["q"]), retrieve: async () => [], judge: llm(["{}"]) })).toBeNull();
  });
});
