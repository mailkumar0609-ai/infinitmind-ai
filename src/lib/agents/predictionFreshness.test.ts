import { describe, expect, it } from "vitest";
import { predictionIsFresh, PREDICTION_MAX_AGE_MS } from "./predictionFreshness";

const now = Date.parse("2026-10-31T09:00:00Z");
const latest = "2026-10-31T08:00:00Z";

describe("predictionIsFresh", () => {
  it("reuses a prediction computed after the latest submission and less than a day ago", () => {
    expect(predictionIsFresh({ computedAt: "2026-10-31T08:30:00Z", latestAttemptAt: latest }, latest, now)).toBe(true);
  });

  it("recomputes after a new submission", () => {
    expect(predictionIsFresh({ computedAt: "2026-10-31T08:30:00Z", latestAttemptAt: "2026-10-30T10:00:00Z" }, latest, now)).toBe(false);
  });

  it("recomputes when the stored prediction is older than a day", () => {
    const old = new Date(now - PREDICTION_MAX_AGE_MS - 60_000).toISOString();
    expect(predictionIsFresh({ computedAt: old, latestAttemptAt: latest }, latest, now)).toBe(false);
  });

  it("handles students with no submissions and no stored prediction", () => {
    expect(predictionIsFresh(null, null, now)).toBe(false);
    expect(predictionIsFresh({ computedAt: "2026-10-31T08:30:00Z", latestAttemptAt: null }, null, now)).toBe(true);
  });
});
