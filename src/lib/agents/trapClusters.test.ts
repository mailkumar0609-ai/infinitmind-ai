import { describe, expect, it } from "vitest";
import { acceptedGroups, checkClusters, needsRebuild, type ChapterTrap } from "./trapClusters";

const traps: ChapterTrap[] = Array.from({ length: 10 }, (_, i) => ({ ref: `q${i}:B`, trap: `reason ${i}`, kind: "concept_confusion" }));
const g = (refs: string[], name = "Mixes up light and dark reaction sites", fix = "Light reactions happen in the thylakoids; the Calvin cycle happens in the stroma") => ({ name, fix, refs });

describe("chapter misunderstandings", () => {
  it("keeps valid groups, biggest first, and drops bad ones", () => {
    const raw = JSON.stringify({ m: [g(["q0:B", "q1:B"]), g(["q2:B", "q3:B", "q4:B"]), g(["q5:B", "q6:B"]), g(["q6:B", "q7:B"]), g(["q8:B", "zz:A"]), g(["q9:B"])] });
    const r = checkClusters(raw, traps);
    expect("groups" in r && r.groups.map((x) => x.refs.length)).toEqual([3, 2, 2]); // reused ref, unknown ref and single-ref groups dropped
  });
  it("rejects too few groups or too little coverage", () => {
    expect(checkClusters(JSON.stringify({ m: [g(["q0:B", "q1:B"])] }), traps)).toEqual({ why: "too few groups" });
    const many = Array.from({ length: 40 }, (_, i) => ({ ref: `x${i}:A`, trap: "r", kind: "wrong_fact" }));
    expect(checkClusters(JSON.stringify({ m: [g(["x0:A", "x1:A"]), g(["x2:A", "x3:A"]), g(["x4:A", "x5:A"])] }), many)).toEqual({ why: "too few traps covered" });
  });
  it("reads the checker and decides rebuilds", () => {
    expect([...acceptedGroups('{"c":[{"i":0,"ok":true},{"i":1,"ok":false},{"i":7,"ok":true}]}', 3)]).toEqual([0]);
    expect([needsRebuild(11, null), needsRebuild(12, null), needsRebuild(14, 12), needsRebuild(15, 12)]).toEqual([false, true, false, true]);
  });
});
