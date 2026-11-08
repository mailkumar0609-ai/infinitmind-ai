import { describe, expect, it } from "vitest";
import { personalKind, sectionRecord } from "./classOpening";

const r = (question_id: string, chosen: string | null, answered_at: string) => ({ question_id, chosen, answered_at });

describe("class opening, personal line", () => {
  const keys = new Map<string, string | null>([["q1", "A"], ["q2", "B"], ["q3", null], ["q4", "BONUS"]]);
  it("counts each question once by the latest answer and skips unknown keys", () => {
    const rec = sectionRecord([r("q1", "B", "2026-01-01"), r("q1", "A", "2026-02-01"), r("q2", "C", "2026-01-05"), r("q3", "A", "2026-01-06"), r("q4", "A", "2026-01-07"), r("q2", null, "2026-03-01")], keys);
    expect(rec).toEqual({ tried: 2, wrong: 1 });
  });
  it("speaks only when there is something to say", () => {
    expect(personalKind({ tried: 0, wrong: 0 })).toBeNull();
    expect(personalKind({ tried: 1, wrong: 0 })).toBeNull();
    expect(personalKind({ tried: 3, wrong: 0 })).toBe("classMineRight");
    expect(personalKind({ tried: 3, wrong: 2 })).toBe("classMineWrong");
  });
});
