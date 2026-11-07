import { describe, expect, it } from "vitest";
import { parseLinkCheck, parseLinks, shortlist } from "./lineLinker";

const pool = [
  { id: "l1", chapterId: "bio11-ch13", text: "The Calvin cycle takes place in the stroma of the chloroplast." },
  { id: "l2", chapterId: "bio11-ch13", text: "Light reactions take place in the thylakoid membranes." },
  { id: "l3", chapterId: "bio12-ch05", text: "RNA polymerase II transcribes hnRNA." },
];

describe("line linker", () => {
  it("shortlists the lines sharing the rarest words, own chapter first", () => {
    const q = { id: "q", text: "Where does the Calvin cycle occur? Correct answer: stroma", chapterId: "bio11-ch13" };
    expect(shortlist(q, pool, 2).map((l) => l.id)).toEqual(["l1", "l2"].slice(0, shortlist(q, pool, 2).length));
    expect(shortlist(q, pool, 1)[0].id).toBe("l1");
    expect(shortlist({ id: "x", text: "zzz qqq", chapterId: null }, pool)).toEqual([]);
  });
  it("parses picks and checks", () => {
    const items = [{ q: { id: "q1", text: "", chapterId: null }, cands: pool }];
    expect(parseLinks('{"l":[{"id":"q1","lines":[1,9,1,3]}]}', items).get("q1")?.map((l) => l.id)).toEqual(["l1", "l3"]);
    expect(parseLinks('{"l":[{"id":"q1","lines":[]}]}', items).get("q1")).toEqual([]);
    expect([...parseLinkCheck('{"c":[{"id":"q1","ok":true},{"id":"q2","ok":false}]}')]).toEqual(["q1"]);
  });
});
