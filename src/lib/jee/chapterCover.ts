import type { SubjectId } from "@/config/neetPattern";

/**
 * How much of a paper the most asked chapters really covered, in %, on papers the list had not seen (chapterCover.test.ts computes
 * these from the official questions). JEE Main: list from 2024–25, tested on 2026. JEE Advanced: each year 2020–2026 from 2013 up to
 * the year before. Giving newer years more weight was tried and did not help.
 */
export const COVER_STEPS = [8, 12, 16, 20] as const;
export const CHAPTER_COVER: Record<"main" | "advanced", Partial<Record<SubjectId, number[]>>> = {
  main: { mathematics: [53, 71, 90, 95], physics: [40, 57, 69, 79], chemistry: [54, 73, 92, 100] },
  advanced: { mathematics: [55, 76, 86, 98], physics: [49, 69, 83, 93], chemistry: [60, 79, 95, 99] },
};
