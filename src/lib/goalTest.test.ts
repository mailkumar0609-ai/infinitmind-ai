import { describe, expect, it } from "vitest";
import { predictionSections } from "./goalTest";

describe("predictionSections", () => {
  it("asks only for the subjects still missing, capped at 20 each, Biology split", () => {
    expect(predictionSections({ physics: 12, chemistry: 0, biology: 0 })).toEqual([{ subject: "physics", questions: 12 }]);
    expect(predictionSections({ physics: 30, chemistry: 5, biology: 15 })).toEqual([
      { subject: "physics", questions: 20 },
      { subject: "chemistry", questions: 5 },
      { subject: "botany", questions: 8 },
      { subject: "zoology", questions: 7 },
    ]);
    expect(predictionSections({})).toEqual([]);
  });
});
