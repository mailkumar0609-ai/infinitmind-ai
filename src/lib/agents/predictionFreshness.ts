/**
 * When a stored score prediction (table prediction_cache, migration 0035) can be reused instead of recomputed.
 * Reused only if the student has submitted nothing since it was computed and it is less than a day old (the 60-day
 * window moves with the calendar). Pure: unit-tested in predictionFreshness.test.ts.
 */
export const PREDICTION_MAX_AGE_MS = 24 * 3_600_000;

export interface StoredPrediction {
  computedAt: string;
  latestAttemptAt: string | null;
}

export function predictionIsFresh(stored: StoredPrediction | null, latestAttemptAt: string | null, nowMs: number): boolean {
  if (!stored) return false;
  const sameLatest = (stored.latestAttemptAt === null ? null : Date.parse(stored.latestAttemptAt)) === (latestAttemptAt === null ? null : Date.parse(latestAttemptAt));
  return sameLatest && nowMs - Date.parse(stored.computedAt) < PREDICTION_MAX_AGE_MS;
}
