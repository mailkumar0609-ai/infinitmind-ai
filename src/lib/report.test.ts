import { describe, expect, it } from "vitest";
import { markTest } from "@/lib/agents/marker";
import { BIOLOGY_PYQ_PATTERN } from "@/config/neetPattern";
import {
  chapterTable,
  formatDuration,
  marksMissed,
  negativeMarksLost,
  sectionsToRevise,
  toAnswerKey,
  formatKey,
  highlight,
  passagesToShow,
  toMarkingInput,
  type KeyRow,
  type ResponseRow,
  type SectionRef,
} from "./report";

const keys: KeyRow[] = [
  { questionId: "q1", subject: "botany", chapterId: "ch1", answer: "A" },
  { questionId: "q2", subject: "botany", chapterId: "ch1", answer: "B" },
  { questionId: "q3", subject: "zoology", chapterId: "ch2", answer: "C" },
  { questionId: "q4", subject: "zoology", chapterId: "ch2", answer: "D" },
  { questionId: "q5", subject: "zoology", chapterId: null, answer: "x" }, // bad key → ungraded
];
const row = (q: string, chosen: string | null, t: number | null = 30): ResponseRow => ({
  question_id: q,
  chosen,
  time_taken_sec: t,
  confidence: null,
  answered_at: "2026-10-21T04:00:00Z",
});

function mark(rows: ResponseRow[]) {
  const { test, responses } = toMarkingInput("t1", BIOLOGY_PYQ_PATTERN.id, keys, rows);
  return markTest(test, responses, BIOLOGY_PYQ_PATTERN);
}

describe("report helpers", () => {
  it("maps keys safely", () => {
    expect(toAnswerKey("A")).toBe("A");
    expect(toAnswerKey("BONUS")).toBe("BONUS");
    expect(toAnswerKey("E")).toBeNull();
    expect(toAnswerKey(null)).toBeNull();
    expect(toAnswerKey("C,A")).toEqual(["A", "C"]);
    expect(toAnswerKey("B,B")).toBe("B");
    expect(toAnswerKey("A,E")).toBeNull();
    expect(formatKey(["A", "C"])).toBe("A or C");
  });

  it("marks DB rows with the deterministic Marker", () => {
    // q1 right, q2 wrong, q3 visited but blank, q4 never visited, q5 has no valid key
    const r = mark([row("q1", "A"), row("q2", "C"), row("q3", null, 12), row("q5", "A")]);
    expect(r.total.score).toBe(4 - 1);
    expect(r.total.maxScore).toBe(16);
    expect(r.total).toMatchObject({ correct: 1, wrong: 1, unattempted: 2, ungraded: 1 });
    expect(r.totalTimeSec).toBe(30 + 30 + 12 + 30);
    expect(negativeMarksLost(r, BIOLOGY_PYQ_PATTERN)).toBe(1);
    expect(marksMissed(r, BIOLOGY_PYQ_PATTERN)).toBe(3 * 4 + 1);
  });

  it("does not mark questions whose key is disputed", () => {
    const disputed = keys.map((k) => (k.questionId === "q1" ? { ...k, keyStatus: "disputed" } : k));
    const { test, responses } = toMarkingInput("t1", BIOLOGY_PYQ_PATTERN.id, disputed, [row("q1", "A")]);
    const r = markTest(test, responses, BIOLOGY_PYQ_PATTERN);
    expect(r.questions[0].outcome).toBe("ungraded");
    expect(r.total.maxScore).toBe(12);
  });

  it("orders chapters weakest first", () => {
    const r = mark([row("q1", "A"), row("q2", "B"), row("q3", "A"), row("q4", null)]);
    const rows = chapterTable(r.byChapter, new Map([["ch1", "Plant Kingdom"]]));
    expect(rows.map((x) => x.chapterId)).toEqual(["ch2", "ch1"]);
    expect(rows[0]).toMatchObject({ name: "ch2", questions: 2, wrong: 1, skipped: 1, score: -1, maxScore: 8 });
    expect(rows[1]).toMatchObject({ name: "Plant Kingdom", share: 1 });
  });

  it("lists NCERT sections behind wrong and skipped questions", () => {
    const r = mark([row("q1", "B"), row("q2", "C"), row("q3", null)]);
    const s = (id: string): SectionRef => ({ id, sectionNo: id, title: id, chapterId: "ch" });
    const map = new Map([
      ["q1", s("s1")],
      ["q2", s("s1")],
      ["q3", s("s2")],
      ["q4", s("s2")],
    ]);
    expect(sectionsToRevise(r, map)).toEqual([
      { ...s("s1"), wrong: 2, skipped: 0 },
      { ...s("s2"), wrong: 0, skipped: 2 },
    ]);
  });

  it("formats durations", () => {
    expect(formatDuration(45)).toBe("45 s");
    expect(formatDuration(725)).toBe("12 min");
    expect(formatDuration(3900)).toBe("1 h 05 min");
  });

  it("shows confident or human NCERT links only, best first", () => {
    const links = [
      { rank: 2, score: 0.3 },
      { rank: 1, score: 0.5 },
      { rank: 3, score: 0.05 },
      { rank: 3, score: 0.01, linkedBy: "human" },
    ];
    expect(passagesToShow(links).map((l) => l.rank)).toEqual([1, 2]);
    expect(passagesToShow([{ rank: 1, score: 0.05 }])).toEqual([]);
    expect(passagesToShow([{ rank: 1, score: 0.01, linkedBy: "human" }])).toHaveLength(1);
    expect(passagesToShow([{ rank: 1, score: null, linkedBy: "generator" }])).toHaveLength(1);
  });

  it("highlights query words in a passage", () => {
    const parts = highlight("Replication of DNA occurs in the S phase. DNA replicates once.", "dna replication phase");
    expect(parts.filter((p) => p.hit).map((p) => p.text)).toEqual(["Replication", "phase", "replicates"]);
    expect(parts.map((p) => p.text).join("")).toBe("Replication of DNA occurs in the S phase. DNA replicates once.");
    expect(highlight("abc", "a")).toEqual([{ text: "abc", hit: false }]);
  });
});
