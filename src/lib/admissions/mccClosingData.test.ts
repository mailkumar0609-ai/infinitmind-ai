import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

type Row = { institute: string; course: string; quota: string; category: string; closingRank: number; allotted: number };
const load = (f: string) => JSON.parse(readFileSync(`data/processed/${f}`, "utf8")) as { round: number; rows: Row[] };
const key = (r: Row) => [r.institute, r.course, r.quota, r.category].join("|");

describe("MCC closing ranks over all rounds", () => {
  const all = load("mcc_closing_2026.json");
  const r1 = load("mcc_round1_2026.json");

  it("covers every Round 1 row and never lowers a closing rank", () => {
    const now = new Map(all.rows.map((r) => [key(r), r]));
    expect(now.size).toBe(all.rows.length);
    for (const r of r1.rows) expect(now.get(key(r))!.closingRank).toBeGreaterThanOrEqual(r.closingRank);
    expect(all.round).toBeGreaterThanOrEqual(3);
  });

  it("has only known courses and categories, with sane ranks", () => {
    const cats = new Set(["General", "OBC", "SC", "ST", "EWS", "General PwD", "OBC PwD", "SC PwD", "ST PwD", "EWS PwD"]);
    for (const r of all.rows) {
      expect(["MBBS", "BDS", "B.Sc. Nursing"]).toContain(r.course);
      expect(cats.has(r.category), r.category).toBe(true);
      expect(r.closingRank).toBeGreaterThan(0);
      expect(r.closingRank).toBeLessThan(3_000_000);
      expect(r.allotted).toBeGreaterThan(0);
      expect(r.institute.length).toBeGreaterThan(5);
    }
  });

  it("has no quota text that is really a piece of an institute name", () => {
    const quotas = new Set(all.rows.map((r) => r.quota));
    expect(quotas.size).toBeLessThan(40);
  });
});
