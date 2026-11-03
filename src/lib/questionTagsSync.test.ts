import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { NEGATIVE_SRC, COMBINATION_SRC } from "./questionTags";

// The tagger script keeps its own copy of the two patterns (it runs outside Next). This checks the copies match.
describe("trap patterns in scripts/db/tag_traps.mjs", () => {
  const script = readFileSync("scripts/db/tag_traps.mjs", "utf8");
  it("NEGATIVE matches the app", () => {
    expect(script).toContain(NEGATIVE_SRC);
  });
  it("COMBINATION matches the app", () => {
    expect(script).toContain(COMBINATION_SRC);
  });
});
