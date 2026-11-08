import { describe, expect, it } from "vitest";
import type { LLMProvider, LLMRequest } from "@/lib/llm";
import {
  buildPrompt,
  evidenceInPassage,
  extractJson,
  generateQuestions,
  overlap,
  pickStyleExamples,
  type GenerateRequest,
  type StyleExample,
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
    // a numerical carries a calc that code recomputes: its value ("0.8 N") need not appear in the NCERT evidence
    const numeric = await generateQuestions(
      req({ count: 1 }),
      fake([JSON.stringify({ questions: [{ ...good, options: { ...good.options, B: "Centrosome" }, calc: "800*0.2*5e-4*10" }] }), '{"answers":["B"]}']),
    );
    expect(numeric.drafts[0].warnings).toEqual([]);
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

describe("Exemplar style examples", () => {
  const ex = (id: string, style: string, stem = `Exemplar question ${id} about cell organelles?`): StyleExample => ({
    id,
    stem,
    style,
    answer: "C",
    options: { A: "Ribosome", B: "Lysosome", C: "Mitochondrion", D: "Golgi body" },
  });
  const pool = [ex("e1", "direct"), ex("e2", "statement-based"), ex("e3", "direct"), ex("e4", "multi-statement"), ex("e5", "direct")];

  it("picks at most three, same style first, and rotates with the passage", () => {
    const a = pickStyleExamples(pool, "statement-based", "p1");
    expect(a).toHaveLength(3);
    expect(a.slice(0, 2).map((e) => e.style).sort()).toEqual(["multi-statement", "statement-based"]);
    expect(pickStyleExamples(pool, "direct", "p1").every((e) => e.style === "direct")).toBe(true);
    const starts = new Set(["p1", "p2", "p3", "p4", "p5", "p6"].map((p) => pickStyleExamples(pool, "direct", p)[0].id));
    expect(starts.size).toBeGreaterThan(1);
    expect(pickStyleExamples([], "direct", "p1")).toEqual([]);
  });

  it("shows examples as style only, with their key", () => {
    const p = buildPrompt(req({ styleExamples: [ex("e1", "direct")] }));
    expect(p.user).toContain("<style_examples>");
    expect(p.user).toContain("STYLE ONLY");
    expect(p.user).toContain("(D) Golgi body\nAnswer: C");
    expect(buildPrompt(req()).user).not.toContain("style_examples");
  });

  it("drops a draft that copies a style example", async () => {
    const llm = fake([JSON.stringify({ questions: [good] }), '{"answers":["B"]}']);
    const r = await generateQuestions(req({ styleExamples: [ex("e1", "direct", "Which cell organelle is called the power house of the cell?")] }), llm);
    expect(r.drafts).toHaveLength(0);
    expect(r.rejected[0].reason).toBe("too close to an existing question");
  });
});

describe("extractJson reads every reply shape the models send", async () => {
  const { extractJson } = await import("./generator");
  it("an object, a fenced object, a bare list (Gemini JSON mode), an object inside text", () => {
    expect(extractJson('{"questions":[{"a":1}]}')).toEqual({ questions: [{ a: 1 }] });
    expect(extractJson('```json\n{"answers":["A"]}\n```')).toEqual({ answers: ["A"] });
    expect(extractJson('[\n  {"stem": "x"},\n  {"stem": "y"}\n]')).toEqual({ questions: [{ stem: "x" }, { stem: "y" }] });
    expect(extractJson('Here you go: {"answers":["B"]} done')).toEqual({ answers: ["B"] });
  });
});

describe("extractJson repair", () => {
  it("repairs lone backslashes and raw line breaks inside strings, keeping the words", async () => {
    const { extractJson } = await import("./generator");
    const raw = '{"idea":[{"text":"rho = \\alpha T\nand \\Delta V","cite":[1]}]}';
    const j = extractJson(raw) as { idea: { text: string }[] };
    expect(j.idea[0].text).toBe("rho = \\alpha T\nand \\Delta V");
    expect(() => extractJson("{not json")).toThrow();
  });
});
