import { describe, expect, it } from "vitest";
import data from "../../../data/processed/neet_state_closing.json";
import { SPLIT_LISTS, stateSeats, type NeetStateData } from "./neetState";

const d = data as unknown as NeetStateData;
const q = { state: "Bihar", rank: 12000, category: "General" as const, course: "MBBS" as const, girl: false };

describe("state-quota seats (NEET)", () => {
  it("official data is sound and holds no person", () => {
    expect(d.sources.map((s) => s.state)).toEqual(["Bihar", "Madhya Pradesh", "Haryana", "Jharkhand"]);
    for (const r of d.rows) {
      expect(r).toHaveLength(6);
      expect(d.institutes[r[1]]).toBeTruthy();
      expect(["MBBS", "BDS"]).toContain(r[2]);
      expect(["OPEN", "EWS", "OBC-NCL", "BC", "EBC", "SC", "ST", "MGT", ...SPLIT_LISTS]).toContain(r[3]);
      expect(r[5]).toBeGreaterThan(0);
    }
    expect(d.institutes.map((i) => i[0]).join(" ")).not.toMatch(/\d{7,}/);
  });
  it("PMC Patna, open seat: 7,374 in the official lists", () => {
    const pmc = (rank: number) => stateSeats(d, { ...q, rank })!.seats.find((s) => /^P\.M\.C/.test(s.institute));
    expect(pmc(6000)).toMatchObject({ closing: 7374, fit: "clear" });
    expect(pmc(7300)?.fit).toBe("inside");
    expect(pmc(7900)?.fit).toBe("near");
    expect(pmc(9000)).toBeUndefined();
  });
  it("a boy or a general student never sees a seat that is not open to them", () => {
    const boy = stateSeats(d, { ...q, rank: 30000, category: "OBC" })!.seats;
    expect(boy.some((s) => s.girls)).toBe(false);
    expect(new Set(stateSeats(d, { ...q, rank: 1 })!.seats.map((s) => s.seat))).toEqual(new Set(["OPEN"]));
    expect(boy.some((s) => s.seat === "EBC")).toBe(true);
  });
  it("Haryana and Jharkhand: PGIMS Rohtak open 8,442, RIMS Ranchi open 12,364; halves of a category and management seats stay apart", () => {
    const hr = stateSeats(d, { ...q, state: "Haryana", rank: 8000, category: "SC" })!.seats;
    expect(hr.find((s) => /Dayal Sharma/.test(s.institute) && s.seat === "OPEN")?.closing).toBe(8442);
    expect(hr.some((s) => s.seat === "SC (OSC)") && hr.some((s) => s.seat === "SC (DSC)") && hr.some((s) => s.seat === "MGT")).toBe(true);
    const jh = stateSeats(d, { ...q, state: "Jharkhand", rank: 12000 })!.seats;
    expect(jh.find((s) => /^Rajendra/.test(s.institute))).toMatchObject({ closing: 12364, fit: "inside" });
    expect(new Set(jh.map((s) => s.seat))).toEqual(new Set(["OPEN"]));
  });
  it("other states: no list instead of a wrong one", () => expect(stateSeats(d, { ...q, state: "Kerala" })).toBeNull());
});
