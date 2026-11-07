import { describe, expect, it } from "vitest";
import type { LLMProvider } from "@/lib/llm";
import { applyCheck, validateSheet, writeSheet, type SheetSourceLine } from "./sheetWriter";

const lines: SheetSourceLine[] = [
  { n: 1, id: "a", text: "Mitochondria are the sites of aerobic respiration.", asked: 5 },
  { n: 2, id: "b", text: "The inner membrane forms a number of infoldings called the cristae towards the matrix.", asked: 3 },
  { n: 3, id: "c", text: "Mitochondria divide by fission and contain single circular DNA and 70S ribosomes.", asked: 4 },
  { n: 4, id: "d", text: "Ribosomes were first observed by George Palade (1953) as dense particles.", asked: 2 },
  { n: 5, id: "e", text: "Lysosomes are rich in hydrolytic enzymes, optimally active at acidic pH.", asked: 2 },
];
const draft = {
  summary: [{ text: "Mitochondria make energy by aerobic respiration.", lines: [1] }, { text: "Inner membrane folds into cristae.", lines: [2] }, { text: "They have their own DNA.", lines: [3] }, { text: "Bad cite.", lines: [99] }],
  facts: [
    { text: "**Cristae** are infoldings of the inner membrane.", line: 2 },
    { text: "Mitochondria have **70S** ribosomes.", line: 3 },
    { text: "Mitochondrial DNA is **circular**.", line: 3 },
    { text: "**Palade** first observed ribosomes.", line: 4 },
    { text: "**Lysosomes** work at acidic pH.", line: 5 },
    { text: "**Lysosomes** work at acidic pH.", line: 5 },
  ],
  numbers: [{ what: "Ribosomes first seen", value: "1953", line: 4 }, { what: "Invented year", value: "1898", line: 4 }],
  mnemonics: [{ text: "Mito = Mighty power", for: "site of respiration", lines: [1] }],
  traps: [{ text: "Mitochondrial ribosomes are 70S, not 80S.", lines: [3] }],
};

describe("revision sheet writer: code checks", () => {
  it("drops bad citations, duplicates and any number not written in its line", () => {
    const c = validateSheet(draft, lines);
    expect(c.summary).toHaveLength(3);
    expect(c.facts).toHaveLength(5);
    expect(c.numbers).toEqual([{ what: "Ribosomes first seen", value: "1953", line: "d" }]);
    expect(c.summary[0].lines).toEqual(["a"]);
  });
});

describe("checker verdict", () => {
  it("drops exactly the items marked bad; an unreadable reply publishes nothing", () => {
    const c = validateSheet(draft, lines);
    const r = applyCheck(c, JSON.stringify({ bad: [{ item: "facts#1", why: "x" }, { item: "mnemonics#0", why: "does not map" }] }))!;
    expect(r.content.facts.map((f) => f.text)).not.toContain("Mitochondria have **70S** ribosomes.");
    expect(r.content.mnemonics).toEqual([]);
    expect(r.dropped).toHaveLength(2);
    expect(applyCheck(c, "sorry")).toBeNull();
  });
});

describe("writeSheet", () => {
  const llm = (text: string) => ({ complete: async () => ({ text, inputTokens: 1, outputTokens: 1, model: "m" }) }) as unknown as LLMProvider;
  it("publishes when enough survives both checks", async () => {
    const r = await writeSheet("Cell", lines, llm(JSON.stringify(draft)), llm('{"bad":[]}'));
    expect(r.ok).toBe(true);
  });
  it("does not publish when the checker removes too much", async () => {
    const bad = { bad: [0, 1, 2].map((i) => ({ item: `facts#${i}`, why: "x" })) };
    const r = await writeSheet("Cell", lines, llm(JSON.stringify(draft)), llm(JSON.stringify(bad)));
    expect(r).toMatchObject({ ok: false });
  });
});
