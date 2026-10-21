import { describe, expect, it } from "vitest";
import { toForecasts, toStudyPlan, type ForecastRow, type StudyPlanRow } from "./forecaster";

const row = (id: string, subject: string, p: number, e: number | null): ForecastRow => ({
  concept_id: id,
  probability: p,
  expected_questions: e,
  model_version: "s7-recency-v1",
  target_year: 2027,
  concepts: { name_en: id, chapter_id: id.split("-").slice(0, 2).join("-"), chapters: { name_en: "Ch", subject_id: subject } },
});

describe("toForecasts", () => {
  const rows = [
    row("bio11-ch02-fungi", "botany", 0.55, 0.74),
    row("bio12-ch09-rdna-process", "zoology", 0.85, 1.91),
    row("bio12-ch06-evidences", "zoology", 0.7, 1.66),
    row("bio11-ch02-plantae-animalia", "botany", 0.15, null),
  ];

  it("sorts by expected questions, highest first", () => {
    expect(toForecasts(rows, { targetYear: 2027 }).map((f) => f.conceptId)).toEqual([
      "bio12-ch09-rdna-process",
      "bio12-ch06-evidences",
      "bio11-ch02-fungi",
      "bio11-ch02-plantae-animalia",
    ]);
  });

  it("filters by subject and applies the limit", () => {
    const f = toForecasts(rows, { targetYear: 2027, subjects: ["botany"], limit: 1 });
    expect(f).toHaveLength(1);
    expect(f[0]).toMatchObject({ conceptId: "bio11-ch02-fungi", subject: "botany", chapterId: "bio11-ch02" });
  });

  it("treats a missing expected count as 0 and skips rows without a concept", () => {
    const f = toForecasts([...rows, { ...rows[0], concept_id: "x", concepts: null }], { targetYear: 2027 });
    expect(f).toHaveLength(4);
    expect(f[3].expectedQuestions).toBe(0);
  });
});

const plan = (rank: number, id: string, subject: string, cum: number): StudyPlanRow => ({
  study_rank: rank,
  section_id: id,
  probability: 0.5,
  expected_questions: 0.7,
  questions_per_1000_words: 2,
  cumulative_word_share: cum,
  model_version: "sec-recency-v1",
  target_year: 2027,
  ncert_sections: { section_no: "6.4", title_en: id, word_count: 200, chapter_id: "bio12-ch06", chapters: { name_en: "Evolution", subject_id: subject } },
});

describe("toStudyPlan", () => {
  const rows = [plan(3, "c", "botany", 0.6), plan(1, "a", "zoology", 0.2), plan(2, "b", "botany", 0.45), plan(4, "d", "zoology", 1)];

  it("returns sections in study order", () => {
    expect(toStudyPlan(rows, { targetYear: 2027 }).map((s) => s.sectionId)).toEqual(["a", "b", "c", "d"]);
  });

  it("stops after the section that crosses the word budget", () => {
    expect(toStudyPlan(rows, { targetYear: 2027, wordBudget: 0.5 }).map((s) => s.sectionId)).toEqual(["a", "b", "c"]);
  });

  it("filters by subject", () => {
    expect(toStudyPlan(rows, { targetYear: 2027, subjects: ["zoology"] }).map((s) => s.sectionId)).toEqual(["a", "d"]);
  });
});
