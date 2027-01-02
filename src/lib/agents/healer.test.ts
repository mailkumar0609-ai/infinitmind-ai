import { describe, expect, it } from "vitest";
import { emailLooksDown, isBackground, isQuotaRefusal, nextQuotaReset, saverModel } from "./healer";

describe("self-healing rules", () => {
  it("quota refusals are told apart from short rate limits", () => {
    expect(isQuotaRefusal('LLM request failed: 429 {"error":{"code":429,"message":"You exceeded your current quota, please check your plan"}}')).toBe(true);
    expect(isQuotaRefusal("LLM request failed: 429 RESOURCE_EXHAUSTED GenerateRequestsPerDayPerProjectPerModel")).toBe(true);
    expect(isQuotaRefusal("LLM request failed: 429 Too many requests")).toBe(false);
    expect(isQuotaRefusal("LLM request failed: 503 overloaded")).toBe(false);
  });
  it("the reset is the next midnight in Los Angeles (13:30 IST in winter, 12:30 IST in summer)", () => {
    expect(nextQuotaReset(new Date("2026-11-07T07:47:00Z")).toISOString()).toBe("2026-11-07T08:00:00.000Z");
    expect(nextQuotaReset(new Date("2026-11-07T09:00:00Z")).toISOString()).toBe("2026-11-08T08:00:00.000Z");
    expect(nextQuotaReset(new Date("2026-07-01T05:00:00Z")).toISOString()).toBe("2026-07-01T07:00:00.000Z");
  });
  it("only background work pauses; students keep their AI on the backup model", () => {
    for (const p of ["solutions", "solutions-check", "neet-solutions", "neet-solutions-check", "diagram-gate", "generate", "check-level"]) expect(isBackground(p), p).toBe(true);
    for (const p of ["coordinator", "tutor", "photo", "socratic-query", "explain"]) expect(isBackground(p), p).toBe(false);
    expect(saverModel("gemini", {})).toBe("gemini-2.5-flash-lite");
    expect(saverModel("bedrock", {})).toBeUndefined();
    expect(saverModel("gemini", { LLM_SAVER_MODEL: "x" })).toBe("x");
  });
  it("e-mail is called down only after repeated refusals with no success", () => {
    expect(emailLooksDown({ sent: 0, failed: 3 })).toBe(true);
    expect(emailLooksDown({ sent: 1, failed: 5 })).toBe(false);
    expect(emailLooksDown({ sent: 0, failed: 2 })).toBe(false);
  });
});
