import { describe, expect, it } from "vitest";
import { BIOLOGY_MOCK_PATTERN, BIOLOGY_PYQ_SECTION_B_PATTERN, NEET_UG_PATTERN, type SubjectId } from "@/config/neetPattern";
import { markTest } from "@/lib/agents/marker";
import type { OptionLabel, StudentResponse, Test, TestQuestion } from "@/lib/types";

/** Build a full 180-question NEET test where every answer is "A". */
function fullTest(): Test {
  const questions: TestQuestion[] = [];
  for (const section of NEET_UG_PATTERN.sections) {
    for (let i = 1; i <= section.questions; i++) {
      questions.push({
        questionId: `${section.subject}-${i}`,
        subject: section.subject,
        chapterId: `${section.subject}-ch${(i % 3) + 1}`,
        answer: "A",
      });
    }
  }
  return { id: "t1", patternId: NEET_UG_PATTERN.id, questions };
}

const answerAll = (t: Test, chosen: OptionLabel | null): StudentResponse[] =>
  t.questions.map((q) => ({ questionId: q.questionId, chosen, timeTakenSec: 60 }));

describe("markTest", () => {
  it("scores 720 when every answer is correct", () => {
    const t = fullTest();
    const r = markTest(t, answerAll(t, "A"), NEET_UG_PATTERN);
    expect(r.total.score).toBe(720);
    expect(r.total.maxScore).toBe(720);
    expect(r.accuracy).toBe(1);
    expect(r.attemptRate).toBe(1);
    expect(r.totalTimeSec).toBe(180 * 60);
    expect(r.warnings).toEqual([]);
  });

  it("scores -180 when every answer is wrong", () => {
    const t = fullTest();
    const r = markTest(t, answerAll(t, "B"), NEET_UG_PATTERN);
    expect(r.total.score).toBe(-180);
    expect(r.total.wrong).toBe(180);
    expect(r.wrongQuestionIds).toHaveLength(180);
    expect(r.accuracy).toBe(0);
  });

  it("scores 0 when everything is left blank or no responses are sent", () => {
    const t = fullTest();
    expect(markTest(t, answerAll(t, null), NEET_UG_PATTERN).total.score).toBe(0);
    const none = markTest(t, [], NEET_UG_PATTERN);
    expect(none.total.score).toBe(0);
    expect(none.total.unattempted).toBe(180);
    expect(none.attemptRate).toBe(0);
  });

  it("handles a mixed attempt", () => {
    const t = fullTest();
    const responses: StudentResponse[] = t.questions.map((q, i) => ({
      questionId: q.questionId,
      // 100 correct, 30 wrong, 50 blank
      chosen: i < 100 ? "A" : i < 130 ? "C" : null,
    }));
    const r = markTest(t, responses, NEET_UG_PATTERN);
    expect(r.total).toMatchObject({ correct: 100, wrong: 30, unattempted: 50 });
    expect(r.total.score).toBe(100 * 4 - 30);
    expect(r.accuracy).toBeCloseTo(100 / 130);
    expect(r.attemptRate).toBeCloseTo(130 / 180);
  });

  it("gives bonus marks to everyone, whatever they answered", () => {
    const t = fullTest();
    t.questions[0].answer = "BONUS";
    t.questions[1].answer = "BONUS";
    const responses: StudentResponse[] = [
      { questionId: t.questions[0].questionId, chosen: "D" }, // wrong option, still bonus
      // question 1 left blank, still bonus
    ];
    const r = markTest(t, responses, NEET_UG_PATTERN);
    expect(r.total.bonus).toBe(2);
    expect(r.total.score).toBe(8);
    expect(r.total.maxScore).toBe(720);
    expect(r.wrongQuestionIds).toEqual([]);
  });

  it("accepts any option the official key accepts", () => {
    const t = fullTest();
    t.questions[0].answer = ["A", "C"];
    t.questions[1].answer = ["B", "D"];
    const resp = answerAll(t, "A");
    resp[0] = { questionId: t.questions[0].questionId, chosen: "C" };
    const r = markTest(t, resp, NEET_UG_PATTERN);
    expect(r.questions[0].outcome).toBe("correct");
    expect(r.questions[1].outcome).toBe("wrong");
    expect(r.total.score).toBe(179 * 4 - 1);
  });

  it("excludes questions with no answer key from score and max score", () => {
    const t = fullTest();
    t.questions[0].answer = null;
    const r = markTest(t, answerAll(t, "A"), NEET_UG_PATTERN);
    expect(r.total.ungraded).toBe(1);
    expect(r.total.score).toBe(716);
    expect(r.total.maxScore).toBe(716);
    expect(r.warnings.some((w) => w.includes("no answer key"))).toBe(true);
  });

  it("breaks the score down by subject and chapter", () => {
    const t = fullTest();
    const responses = t.questions.map((q) => ({
      questionId: q.questionId,
      chosen: (q.subject === "botany" ? "A" : null) as OptionLabel | null,
    }));
    const r = markTest(t, responses, NEET_UG_PATTERN);
    const subjects: SubjectId[] = ["physics", "chemistry", "botany", "zoology"];
    for (const s of subjects) expect(r.bySubject[s]?.maxScore).toBe(180);
    expect(r.bySubject.botany?.score).toBe(180);
    expect(r.bySubject.physics?.score).toBe(0);
    expect(r.byChapter["botany-ch1"].correct).toBe(15);
    expect(Object.keys(r.byChapter)).toHaveLength(12);
  });

  it("uses the latest response when a question is answered twice", () => {
    const t = fullTest();
    const id = t.questions[0].questionId;
    const inOrder = markTest(
      t,
      [
        { questionId: id, chosen: "A" },
        { questionId: id, chosen: "B" },
      ],
      NEET_UG_PATTERN,
    );
    expect(inOrder.questions[0].outcome).toBe("wrong");

    const byTime = markTest(
      t,
      [
        { questionId: id, chosen: "A", answeredAt: "2026-10-20T10:05:00Z" },
        { questionId: id, chosen: "B", answeredAt: "2026-10-20T10:01:00Z" },
      ],
      NEET_UG_PATTERN,
    );
    expect(byTime.questions[0].outcome).toBe("correct");
  });

  it("ignores responses to unknown questions with a warning", () => {
    const t = fullTest();
    const r = markTest(t, [{ questionId: "not-in-test", chosen: "A" }], NEET_UG_PATTERN);
    expect(r.total.score).toBe(0);
    expect(r.warnings).toContain('Ignored response to unknown question "not-in-test".');
  });

  it("marks a 90-question Biology mock out of 360", () => {
    const t = fullTest();
    const bio: Test = {
      id: "bio",
      patternId: BIOLOGY_MOCK_PATTERN.id,
      questions: t.questions.filter((q) => q.subject === "botany" || q.subject === "zoology"),
    };
    const r = markTest(bio, answerAll(bio, "A"), BIOLOGY_MOCK_PATTERN);
    expect(r.total.score).toBe(360);
    expect(r.warnings).toEqual([]);
  });

  describe("Section B (answer any 10 of 15)", () => {
    const pattern = BIOLOGY_PYQ_SECTION_B_PATTERN;
    // Botany 101–150 of a 2021–2024 paper: 35 in Section A, 15 in Section B (136–150). All keys "A".
    const test: Test = {
      id: "s",
      patternId: pattern.id,
      questions: Array.from({ length: 50 }, (_, i) => ({
        questionId: `b${101 + i}`,
        subject: "botany" as const,
        answer: "A" as const,
        qNo: 101 + i,
      })),
    };
    const answer = (nums: number[], chosen: OptionLabel = "A"): StudentResponse[] =>
      nums.map((n) => ({ questionId: `b${n}`, chosen }));
    const range = (a: number, b: number) => Array.from({ length: b - a + 1 }, (_, i) => a + i);

    it("evaluates only the first 10 attempted questions in Section B", () => {
      const r = markTest(test, answer([...range(101, 135), ...range(136, 147)]), pattern);
      expect(r.total.correct).toBe(45);
      expect(r.total.excluded).toBe(5); // 146, 147 answered but over the limit + 148–150 unanswered
      expect(r.total.score).toBe(180);
      expect(r.total.maxScore).toBe(180);
      expect(r.questions.find((q) => q.questionId === "b146")?.outcome).toBe("excluded");
      expect(r.warnings.some((w) => w.includes("botany-B"))).toBe(true);
    });

    it("counts unanswered places when fewer than 10 are attempted", () => {
      const r = markTest(test, answer([...range(101, 135), 140, 150]), pattern);
      expect(r.total.correct).toBe(37);
      expect(r.total.unattempted).toBe(8);
      expect(r.total.excluded).toBe(5);
      expect(r.total.maxScore).toBe(180);
    });

    it("applies negative marks to evaluated wrong answers only", () => {
      const r = markTest(test, answer(range(136, 150), "B"), pattern);
      expect(r.total.wrong).toBe(10);
      expect(r.total.score).toBe(-10);
    });
  });
});
