/**
 * Test builder agent — assembles mocks and chapter tests from APPROVED questions only,
 * weighted by the forecast and the student's weak concepts.
 */

import type { ExamPattern } from "@/config/neetPattern";
import type { Test } from "@/lib/types";

export interface BuildTestRequest {
  pattern: ExamPattern;
  studentId?: string;
  kind: "mock" | "chapter" | "daily";
  chapterIds?: string[];
  /** 0 = follow the forecast only, 1 = follow the student's weaknesses only. */
  weaknessWeight?: number;
  /** Skip questions the student has already seen in the last N days. */
  avoidRecentDays?: number;
}

export async function buildTest(_req: BuildTestRequest): Promise<Test> {
  // TODO(Phase 1): select approved questions per section of the pattern,
  // mix difficulty like the real paper, avoid repeats, shuffle options.
  throw new Error("buildTest is not implemented yet");
}
