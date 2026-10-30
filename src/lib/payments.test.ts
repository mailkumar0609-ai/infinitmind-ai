import { createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";
import { checkoutSignatureOk, orderTerms, webhookSignatureOk } from "./payments";
import type { PlanState } from "./plans";

const now = new Date("2026-11-01T06:00:00Z");
const free: PlanState = { plan: "free", source: "free", until: null };
const trial: PlanState = { plan: "plus", source: "trial", until: new Date("2026-11-05T00:00:00Z") };

describe("orderTerms", () => {
  it("prices from config and gives 30 days for a month", () => {
    const r = orderTerms({ plan: "plus", period: "month", current: free, examYear: 2027, now });
    expect(r).toEqual({ ok: true, amountPaise: 29_900, until: new Date("2026-12-01T06:00:00Z") });
  });
  it("adds a month to the end of the same running paid plan, not to a trial", () => {
    const paid: PlanState = { plan: "plus", source: "paid", until: new Date("2026-11-20T00:00:00Z") };
    expect(orderTerms({ plan: "plus", period: "month", current: paid, examYear: 2027, now })).toMatchObject({ until: new Date("2026-12-20T00:00:00Z") });
    expect(orderTerms({ plan: "plus", period: "month", current: trial, examYear: 2027, now })).toMatchObject({ until: new Date("2026-12-01T06:00:00Z") });
  });
  it("runs till the day after NEET", () => {
    const r = orderTerms({ plan: "pro", period: "neet", current: free, examYear: 2027, now });
    expect(r).toEqual({ ok: true, amountPaise: 449_900, until: new Date("2027-05-03T00:00:00Z") });
  });
  it("refuses a lower plan during a higher paid plan, unknown plans and past exams", () => {
    const pro: PlanState = { plan: "pro", source: "paid", until: new Date("2027-01-01T00:00:00Z") };
    expect(orderTerms({ plan: "plus", period: "month", current: pro, examYear: 2027, now })).toEqual({ ok: false, error: "lower" });
    expect(orderTerms({ plan: "free", period: "month", current: free, examYear: 2027, now })).toEqual({ ok: false, error: "invalid" });
    expect(orderTerms({ plan: "plus", period: "year", current: free, examYear: 2027, now })).toEqual({ ok: false, error: "invalid" });
    expect(orderTerms({ plan: "plus", period: "neet", current: free, examYear: 2026, now })).toEqual({ ok: false, error: "invalid" });
  });
});

describe("signatures", () => {
  it("checks the checkout signature", () => {
    const sig = createHmac("sha256", "s3cret").update("order_1|pay_1").digest("hex");
    expect(checkoutSignatureOk("order_1", "pay_1", sig, "s3cret")).toBe(true);
    expect(checkoutSignatureOk("order_1", "pay_2", sig, "s3cret")).toBe(false);
    expect(checkoutSignatureOk("order_1", "pay_1", sig, "other")).toBe(false);
    expect(checkoutSignatureOk("order_1", "pay_1", "", "s3cret")).toBe(false);
  });
  it("checks the webhook signature", () => {
    const body = '{"event":"payment.captured"}';
    const sig = createHmac("sha256", "wh").update(body).digest("hex");
    expect(webhookSignatureOk(body, sig, "wh")).toBe(true);
    expect(webhookSignatureOk(body + " ", sig, "wh")).toBe(false);
    expect(webhookSignatureOk(body, null, "wh")).toBe(false);
  });
});
