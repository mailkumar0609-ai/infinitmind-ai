import { describe, expect, it } from "vitest";
import type { LLMProvider, LLMRequest } from "@/lib/llm";
import {
  buildPrompt,
  evidenceInPassage,
  extractJson,
  generateQuestions,
  overlap,
  type GenerateRequest,
} from "./generator";

const passage = {
  id: "bio11-ch08-s8.5.4-p1",
  chapterName: "Cell: The Unit of Life",
  heading: "8.5.4 Mitochondria",
  content:
    "Mitochondria (sing.: mitochondrion), unless specifically stained, are not easily visible under the microscope. " +
    "The number of mitochondria per cell is variable depending on the physiological activity of the cells. " +
    "Mitochondria are the sites of aerobic respiration. They produce cellular energy in the form of ATP, hence they are called ‘power houses’ of the cell.",
};

const good = {
  stem: "Which cell organelle is called the power house of the cell?",
  options: { A: "Ribosome", B: "Mitochondrion", C: "Lysosome", D: "Golgi body" },
  answer: "B",
  evidence:
    "Mitochondria are the sites of aerobic respiration. They produce cellular energy in the form of ATP, hence they are called 'power houses' of the cell.",
  explanation: "Mitochondria make ATP by aerobic respiration, so NCERT calls them power houses.",
};

function fake(replies: string[]): LLMProvider & { calls: LLMRequest[] } {
  const calls: LLMRequest[] = [];
  return {
    calls,
    async complete(req) {
      calls.push(req);
      return { text: replies.shift() ?? "", model: "fake-model", inputTokens: 100, outputTokens: 50 };
    },
  };
}

const req = (over: Partial<GenerateRequest> = {}): GenerateRequest => ({
  passage,
  style: "direct",
  difficulty: "easy",
  count: 3,
  existingStems: [],
  ...over,
});

describe("generator checks", () => {
  it("accepts evidence copied from the passage, despite quote/space differences", () => {
    expect(evidenceInPassage(good.evidence, passage.content)).toBe(true);
    expect(evidenceInPassage("Mitochondria are the sites of anaerobic respiration.", passage.content)).toBe(false);
    expect(evidenceInPassage("ATP", passage.content)).toBe(false); // too short to prove anything
  });

  it("measures stem overlap", () => {
    expect(overlap("Which organelle is the power house of the cell?", good.stem)).toBeGreaterThanOrEqual(0.6);
    expect(overlap("Name the site of protein synthesis", good.stem)).toBeLessThan(0.3);
  });

  it("reads JSON wrapped in text or fences", () => {
    expect(extractJson('Here:\n```json\n{"a":1}\n```')).toEqual({ a: 1 });
    expect(() => extractJson("no json")).toThrow();
  });

  it("puts the passage, style and existing questions in the prompt", () => {
    const p = buildPrompt(req({ style: "assertion-reason", existingStems: ["Old question about ATP?"] }));
    expect(p.user).toContain("power houses");
    expect(p.user).toContain("Assertion (A)");
    expect(p.user).toContain("Old question about ATP?");
    expect(p.system).toContain("JSON only");
  });
});

describe("generateQuestions", () => {
  it("keeps grounded drafts, drops bad ones with a reason, and flags solver disagreement", async () => {
    const reply = JSON.stringify({
      questions: [
        good,
        { ...good, stem: "Which organelle makes ATP by aerobic respiration in cells?", answer: "B" },
        { ...good, stem: "Mitochondria are visible without staining. Is this right?", evidence: "Mitochondria are always visible under the microscope." },
        { ...good, stem: "Pick the organelle with the stated role here please", options: { A: "X", B: "X", C: "Y", D: "Z" } },
        { stem: "too short" },
      ],
    });
    const llm = fake([reply, '{"answers":["B","C"]}']);
    const r = await generateQuestions(req({ count: 5 }), llm);

    expect(r.drafts.map((d) => d.stem)).toEqual([good.stem, "Which organelle makes ATP by aerobic respiration in cells?"]);
    expect(r.drafts[0].warnings).toEqual([]);
    expect(r.drafts[1].warnings[0]).toContain("chose C");
    const unrelated = await generateQuestions(
      req({ count: 1 }),
      fake([JSON.stringify({ questions: [{ ...good, options: { ...good.options, B: "Centrosome" } }] }), '{"answers":["B"]}']),
    );
    expect(unrelated.drafts[0].warnings).toEqual(["The correct option's words do not appear in the evidence."]);
    expect(r.rejected.map((x) => x.reason)).toEqual([
      "evidence is not copied from the NCERT passage",
      "two options are the same",
      "missing or malformed fields",
    ]);
    expect(r.inputTokens).toBe(200);
    expect(llm.calls[1].temperature).toBe(0);
  });

  it("drops a near-copy of an existing question", async () => {
    const llm = fake([JSON.stringify({ questions: [good] }), '{"answers":["B"]}']);
    const r = await generateQuestions(req({ existingStems: ["Which cell organelle is known as the power house of the cell?"] }), llm);
    expect(r.drafts).toHaveLength(0);
    expect(r.rejected[0].reason).toBe("too close to an existing question");
  });

  it("survives a non-JSON reply and caps the count", async () => {
    const llm = fake(["Sorry, I cannot help."]);
    const r = await generateQuestions(req({ count: 50 }), llm);
    expect(r.drafts).toHaveLength(0);
    expect(r.rejected[0].reason).toContain("not valid JSON");
    expect(llm.calls).toHaveLength(1);
    expect(llm.calls[0].messages[0].content).toContain("Write 5 question(s)");
  });
});
