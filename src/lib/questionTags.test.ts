import { describe, expect, it } from "vitest";
import { trapTags } from "./questionTags";

describe("trapTags", () => {
  it("flags negative stems", () => {
    expect(trapTags("Which of the following is NOT a feature of the cell wall?")).toContain("negative");
    expect(trapTags("All of these except one are correct. Which is incorrect?")).toContain("negative");
    expect(trapTags("Which statement is false about mitosis?")).toContain("negative");
    expect(trapTags("Which of the following are not involved in respiration?")).toContain("negative");
  });

  it("does not flag ordinary stems", () => {
    expect(trapTags("What is the SI unit of force?")).toEqual([]);
    expect(trapTags("Which hormone is secreted by the pancreas?")).toEqual([]);
  });

  it("flags combination questions", () => {
    expect(trapTags("Choose the correct combination of statements.")).toContain("combination");
    expect(trapTags("Select the incorrect answer pair from the list.")).toContain("combination");
  });
});
