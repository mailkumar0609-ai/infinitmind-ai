import { expect, it } from "vitest";
import { readResult, shownBefore } from "./realResults";

it("accepts only a possible score of a past exam", () => {
  const ok = (e: string, d: string, s: string) => readResult(e, d, s, "2027-06-20");
  expect(ok("neet", "2027-05-02", " 512 ")).toEqual({ exam: "neet", exam_date: "2027-05-02", score: 512, max_score: 720 });
  expect(ok("jee-main", "2027-01-24", "-12")?.score).toBe(-12);
  for (const [e, d, s] of [["neet", "2027-07-01", "500"], ["neet", "2027-05-02", "721"], ["jee-main", "2027-01-24", "99.5"], ["jee-main", "2027-01-24", ""], ["x", "2027-01-24", "9"], ["neet", "2027-13-45", "9"]]) expect(ok(e, d, s)).toBeNull();
});
it("compares with the last range shown in the 30 days before the exam, never one shown on the day or after", () => {
  const s = (day: string) => ({ day, low: 1, mid: 2, high: 3 });
  expect(shownBefore([s("2027-03-01"), s("2027-04-20"), s("2027-05-01"), s("2027-05-02"), s("2027-05-09")], "2027-05-02")?.day).toBe("2027-05-01");
  expect(shownBefore([s("2027-03-01")], "2027-05-02")).toBeNull();
});
