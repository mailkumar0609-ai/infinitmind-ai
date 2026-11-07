import { describe, expect, it } from "vitest";
import { checkTraps, parseTrapCheck, parseTraps, trapRequest, type TrapQuestion } from "./trapTagger";

const Q: TrapQuestion = {
  id: "q1",
  stem: "In which part of the chloroplast does the Calvin cycle take place?",
  options: { A: "Thylakoid lumen", B: "Stroma", C: "Grana", D: "Outer membrane" },
  answer: "B",
  ncert: ["The Calvin cycle takes place in the stroma of the chloroplast."],
};
const good = {
  idea: "The Calvin cycle (dark reaction) takes place in the stroma of the chloroplast",
  traps: [
    { label: "A", kind: "concept_confusion", trap: "Confuses the site of light reaction (thylakoid) with Calvin cycle" },
    { label: "C", kind: "concept_confusion", trap: "Thinks grana, where light is absorbed, also fix carbon dioxide" },
    { label: "D", kind: "wrong_fact", trap: "Assumes enzymes for carbon fixation sit on the outer membrane" },
  ],
};

describe("NEET mistake map checks", () => {
  it("accepts a clean tagging, sorted by option", () => {
    const r = checkTraps(Q, good);
    expect("why" in r).toBe(false);
    if (!("why" in r)) expect(r.traps.map((t) => t.label)).toEqual(["A", "C", "D"]);
  });
  it("rejects tagging the key, missing options, bad kinds and traps that call a wrong option right", () => {
    expect(checkTraps(Q, { ...good, traps: [...good.traps, { label: "B", kind: "wrong_fact", trap: "Picks the stroma for no reason at all" }] })).toEqual({ why: "tagged the key" });
    expect(checkTraps(Q, { ...good, traps: good.traps.slice(0, 2) })).toEqual({ why: "labels" });
    expect(checkTraps(Q, { ...good, traps: [{ ...good.traps[0], kind: "guess" }, ...good.traps.slice(1)] })).toEqual({ why: "kind" });
    expect(checkTraps(Q, { ...good, traps: [{ ...good.traps[0], trap: "Option A is actually correct per newer books" }, ...good.traps.slice(1)] })).toEqual({ why: "calls a wrong option right" });
    expect(checkTraps(Q, { doubt: true })).toEqual({ why: "key doubt" });
    expect(checkTraps(Q, undefined)).toEqual({ why: "missing" });
  });
  it("parses writer and checker replies", () => {
    expect(parseTraps(JSON.stringify({ q: [{ id: "q1", ...good }] })).get("q1")?.idea).toBe(good.idea);
    const v = parseTrapCheck('{"c":[{"id":"q1","ok":true},{"id":"q2","ok":false,"why":"trap D wrong"}]}', ["q1", "q2", "q3"]);
    expect([v.get("q1"), v.get("q2"), v.get("q3")]).toEqual([null, "trap D wrong", "not checked"]);
    expect(trapRequest([Q]).messages[0].content).toContain("official_answer");
  });
});
