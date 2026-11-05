import { describe, expect, it } from "vitest";
import { fixSet, topMisconception } from "./misconceptionAgent";
import { tagsFor } from "../../../scripts/learning/tag_distractors";

describe("misconception agent", () => {
  it("needs a slip repeated 3 times", () => {
    expect(topMisconception(["sign", "square"])).toBeNull();
    expect(topMisconception(["square", "sign", "square", "square"])).toEqual({ slip: "square", count: 3 });
  });
  it("fix set: unseen, not excluded, different chapters first", () => {
    const c = [
      { id: "a", chapterId: "c1" },
      { id: "b", chapterId: "c1" },
      { id: "c", chapterId: "c2" },
      { id: "d", chapterId: "c3" },
    ];
    expect(fixSet(c, new Set(["d"]), new Set())).toEqual(["a", "c", "b"]);
    expect(fixSet(c, new Set(), new Set(["a"]))).toEqual(["b", "c", "d"]);
  });
  it("tags the wrong options of a question by the slip they catch", () => {
    const tags = tagsFor({
      id: "q1",
      stem_en: "Find the speed.",
      answer: "A",
      question_options: [
        { label: "A", text_en: "20 m/s" },
        { label: "B", text_en: "-20 m/s" },
        { label: "C", text_en: "200 m/s" },
        { label: "D", text_en: "37 m/s" },
      ],
    });
    expect(tags).toEqual([
      { question_id: "q1", label: "B", misconception: "sign" },
      { question_id: "q1", label: "C", misconception: "powerOfTen" },
    ]);
  });
});
