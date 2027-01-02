/**
 * Does the "90% range" really hold the exam score about 90 times in 100? Real results do not exist yet, so made-up students with a
 * KNOWN ability sit practice and then an exam, and the range is checked against the exam. This tests the arithmetic only:
 * whether real students behave like this can be shown only by real results (see /prediction-record).
 */
import { describe, expect, it } from "vitest";
import type { MarkingResult } from "@/lib/types";
import { predictPaper, partQuestions } from "./predictor";
import { GROUPS, SUBJECT_GROUPS, type SubjectGroup } from "@/config/neetPattern";

function rng(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const CHAPTERS = 18;

/** Share of made-up students whose exam score fell inside the range, and how wide the range was. */
function coverage(perPart: number, harderExam: number, n = 600) {
  const r = rng(7);
  const gauss = () => Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(2 * Math.PI * r());
  let inside = 0;
  let width = 0;
  for (let s = 0; s < n; s++) {
    const level = 0.35 + 0.5 * r();
    const skip = 0.25 * r();
    const weights = {} as Record<SubjectGroup, Map<string, number>>;
    const questions: MarkingResult["questions"] = [];
    let exam = 0;
    for (const g of GROUPS) {
      const subject = SUBJECT_GROUPS[g][0];
      const size = partQuestions(g);
      const own = perPart * (size === 90 ? 2 : 1);
      const ability = level + 0.07 * gauss();
      const ch = Array.from({ length: CHAPTERS }, (_, i) => ({ id: `${g}-${i}`, w: 0.3 + r(), p: Math.min(0.97, Math.max(0.1, ability + 0.13 * gauss())) }));
      weights[g] = new Map(ch.map((c) => [c.id, c.w]));
      const sum = ch.reduce((a, c) => a + c.w, 0);
      const draw = () => {
        let x = r() * sum;
        return ch.find((c) => (x -= c.w) <= 0) ?? ch[0];
      };
      for (let i = 0; i < own; i++) {
        const c = draw();
        const outcome = r() < skip ? "unattempted" : r() < c.p ? "correct" : "wrong";
        questions.push({ questionId: `${g}${i}`, outcome, chapterId: c.id, subject } as unknown as MarkingResult["questions"][number]);
      }
      for (let i = 0; i < size; i++) {
        const c = draw();
        if (r() >= skip) exam += r() < c.p - harderExam ? 4 : -1;
      }
    }
    const p = predictPaper([{ questions } as unknown as MarkingResult], weights);
    if (!p.enoughData) { s--; continue; };
    if (exam >= p.low! && exam <= p.high!) inside++;
    width += p.high! - p.low!;
  }
  return { inside: inside / n, width: Math.round(width / n) };
}

describe("the 90% range, on made-up students of known ability", () => {
  it("holds the exam score at least 9 times in 10 when practice and exam match", () => {
    for (const n of [80, 150, 300]) expect(coverage(n, 0).inside).toBeGreaterThanOrEqual(0.9);
  });
  it("still holds about 9 in 10 when the exam is 5 points of accuracy harder than practice", () => {
    for (const n of [80, 150, 300]) expect(coverage(n, 0.05).inside).toBeGreaterThanOrEqual(0.87);
  });
  it("is not made safe by being useless: under 190 marks wide out of 720", () => expect(coverage(150, 0).width).toBeLessThan(190));
});
