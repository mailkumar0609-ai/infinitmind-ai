import { expect, it } from "vitest";
import { nextForTeacher } from "./teacher";

it("gives each text once, and again after it was changed", () => {
  const all = [{ kind: "note" as const, id: "a", hash: "1" }, { kind: "explanation" as const, id: "q", hash: "2" }];
  const seen = { kind: "note" as const, ref_id: "a", content_hash: "1", verdict: "ok" as const };
  expect(nextForTeacher(all, [])).toMatchObject({ next: { id: "a" }, left: 2 });
  expect(nextForTeacher(all, [seen])).toMatchObject({ next: { id: "q" }, left: 1 });
  expect(nextForTeacher([{ ...all[0], hash: "9" }], [seen]).next?.id).toBe("a");
  expect(nextForTeacher([], [])).toEqual({ next: null, left: 0 });
});
