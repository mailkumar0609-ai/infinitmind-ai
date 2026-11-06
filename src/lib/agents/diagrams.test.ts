import { describe, expect, it } from "vitest";
import { diagramTarget, withDiagrams, type DiagramPoolQ } from "./diagrams";

const q = (id: string, subject: DiagramPoolQ["subject"], chapterId: string, diagram = false, seen = false): DiagramPoolQ => ({ id, subject, chapterId, diagram, seen });

describe("diagramTarget: the real paper's rate", () => {
  it("about 6 in 90 Biology; at least 1 from 5 Biology questions; none below", () => {
    expect(diagramTarget(90)).toBe(5);
    expect(diagramTarget(10)).toBe(1);
    expect(diagramTarget(5)).toBe(1);
    expect(diagramTarget(4)).toBe(0);
  });
});

describe("withDiagrams", () => {
  const set = Array.from({ length: 10 }, (_, i) => q(`b${i}`, "botany", i < 5 ? "bot_a" : "bot_b"));
  it("replaces one Biology question in place with a diagram question from the SAME chapter, unseen first", () => {
    const pool = [...set, q("d_seen", "botany", "bot_b", true, true), q("d_new", "botany", "bot_b", true), q("d_other", "botany", "bot_z", true)];
    const out = withDiagrams(set.map((x) => x.id), pool);
    expect(out).toHaveLength(10);
    expect(out[9]).toBe("d_new");
    expect(out.slice(0, 9)).toEqual(set.slice(0, 9).map((x) => x.id));
  });
  it("other chapters only when allowed (mocks, missions), never across subjects", () => {
    const pool = [...set, q("d_zoo", "zoology", "zoo_a", true), q("d_other", "botany", "bot_z", true)];
    expect(withDiagrams(set.map((x) => x.id), pool)).toEqual(set.map((x) => x.id)); // chapter test on bot_a/bot_b: nothing fits
    expect(withDiagrams(set.map((x) => x.id), pool, { anyChapter: true })).toContain("d_other");
    expect(withDiagrams(set.map((x) => x.id), pool, { anyChapter: true })).not.toContain("d_zoo");
  });
  it("kept questions (review items) are never replaced; sets that already have enough are unchanged", () => {
    const pool = [...set, q("d1", "botany", "bot_a", true)];
    const keep = new Set(set.filter((x) => x.chapterId === "bot_b").map((x) => x.id));
    const out = withDiagrams(set.map((x) => x.id), pool, { keep });
    expect(out[4]).toBe("d1");
    const already = [...set.slice(0, 9).map((x) => x.id), "d1"];
    expect(withDiagrams(already, pool)).toEqual(already);
  });
  it("Physics/Chemistry-only sets are untouched", () => {
    const phy = Array.from({ length: 20 }, (_, i) => q(`p${i}`, "physics", "phy_a"));
    expect(withDiagrams(phy.map((x) => x.id), [...phy, q("d1", "botany", "bot_a", true)], { anyChapter: true })).toEqual(phy.map((x) => x.id));
  });
});
