/** The student's official result next to the range the app showed before it (pure). */
export const RESULT_EXAMS = ["neet", "jee-main", "jee-advanced"] as const;
export type ResultExam = (typeof RESULT_EXAMS)[number];
export const MAX_SCORE: Record<ResultExam, number> = { neet: 720, "jee-main": 300, "jee-advanced": 360 };

/** What was typed in, or null. The date must be in the past; negative scores exist, but not below a quarter of the marks. */
export function readResult(exam: string, date: string, score: string, today: string): { exam: ResultExam; exam_date: string; score: number; max_score: number } | null {
  if (!(RESULT_EXAMS as readonly string[]).includes(exam) || !/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(Date.parse(date)) || date > today || date < "2026-01-01") return null;
  const n = Number(score.trim());
  const max = MAX_SCORE[exam as ResultExam];
  if (!score.trim() || !Number.isInteger(n) || n > max || n < -max / 4) return null;
  return { exam: exam as ResultExam, exam_date: date, score: n, max_score: max };
}

export interface Shown { day: string; low: number; mid: number; high: number }
/** The last range shown in the 30 days before the exam, the same rule as prediction_record() in the database. */
export function shownBefore(all: Shown[], examDate: string): Shown | null {
  const from = new Date(Date.parse(examDate) - 30 * 86_400_000).toISOString().slice(0, 10);
  return all.filter((s) => s.day < examDate && s.day >= from).sort((a, b) => b.day.localeCompare(a.day))[0] ?? null;
}
