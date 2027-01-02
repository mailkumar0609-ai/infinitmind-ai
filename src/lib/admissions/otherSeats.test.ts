import { beforeEach, describe, expect, it, vi } from "vitest";
import raw from "../../../data/processed/state_closing.json";
import { STATE_ROUTES } from "@/config/stateCounselling";
import { fitOf, otherSeats, type OtherData, type OtherQuery } from "./otherSeats";
import { readRemembered, writeRemembered } from "./remember";

const d = raw as unknown as OtherData;
const q: OtherQuery = { exam: "main", rank: 60000, category: "OPEN", state: "Kerala", female: false };
const of = (o: Partial<OtherQuery>, id: string) => otherSeats(d, { ...q, ...o }).find((x) => x.source.id === id)?.seats ?? [];

it("compares one rank with one closing rank", () => {
  expect([fitOf(80, 100), fitOf(100, 100), fitOf(109, 100), fitOf(120, 100), fitOf(1_400_000, 0)]).toEqual(["clear", "inside", "near", null, "clear"]);
});

describe("official lists", () => {
  // read by eye from the official PDFs
  const has = (inst: string, prog: string, quota: string, cat: string, pool: string, close: number) =>
    d.rows.some(([, i, p, a, b, c, v]) => d.institutes[i][0].includes(inst) && d.programs[p] === prog && a === quota && b === cat && c === pool && v === close);
  it("were read into the right columns", () => {
    expect(has("(DTU)", "Computer Science and Engineering", "HS", "OPEN", "N", 14806)).toBe(true);
    expect(has("(DTU)", "Computer Science and Engineering", "OS", "ST", "F", 119845)).toBe(true);
    expect(has("(DTU)", "Computer Science and Engineering (Data Science & Analytics)", "HS", "OBC-NCL", "F", 94701)).toBe(true);
    expect(has("(NSUT)", "Computer Science and Engineering", "OS", "OBC-NCL", "F", 23916)).toBe(true);
    expect(has("(NSUT)", "Architecture (Bachelor of Architecture)", "HS", "OPEN", "N", 4144)).toBe(true);
    expect(has("(IGDTUW)", "Computer Science and Engineering", "HS", "SC", "F", 382266)).toBe(true);
    expect(has("(IIIT-Delhi)", "Computer Science and Engineering", "HS", "EWS", "N", 31941)).toBe(true);
    expect(has("(DSEU)", "Computer Science Engineering (Pusa 1 Campus)", "HS", "OPEN", "N", 133622)).toBe(true);
    expect(has("Acropolis Institute", "Civil Engineering", "HS", "EWS", "N", 1356870)).toBe(true);
    expect(has("Vikash Institute", "Electrical and Electronics Engineering", "AI", "OPEN", "N", 701755)).toBe(true);
    expect(has("Institute of Engineering & Technology, Lucknow", "Computer Science and Engineering", "HS", "OPEN", "N", 35507)).toBe(true);
    expect(has("Chandigarh College of Engineering & Technology", "Computer Science & Engineering", "HS", "OPEN", "N", 122049)).toBe(true);
    expect(has("Chandigarh College of Engineering & Technology", "Computer Science & Engineering", "OS", "OPEN", "N", 61186)).toBe(true);
    expect(has("Bakhtiyarpur", "Civil Engineering", "HS", "OPEN", "N", 2086)).toBe(true);
    expect(has("Bakhtiyarpur", "Computer Science & Engineering", "HS", "EBC", "F", 342)).toBe(true);
  });
  it("have no column codes or broken cells as names", () => expect(d.programs.filter((p) => /^(Analytics|Engineering$)|LEAR\b|\bGender\b|\bGeneral\b/.test(p))).toEqual([]));
});

describe("who sees what", () => {
  it("keeps state seats for the state and shows it first", () => {
    expect(of({}, "delhi").every((s) => s.quota === "OS")).toBe(true);
    expect(of({}, "mp").every((s) => s.quota === "AI")).toBe(true);
    const local = otherSeats(d, { ...q, rank: 200000, state: "Madhya Pradesh" });
    expect(local[0].source.id).toBe("mp");
    expect(local[0].seats.some((s) => s.quota === "HS")).toBe(true);
  });
  it("uses the common rank for category seats, and girls' seats only for girls", () => {
    expect(of({ rank: 100000, category: "SC", state: "Delhi" }, "delhi").some((s) => s.seat === "SC")).toBe(true);
    expect(of({ state: "Delhi", rank: 100000 }, "delhi").some((s) => s.femaleSeat)).toBe(false);
    expect(of({ state: "Delhi", rank: 100000, female: true }, "delhi").some((s) => s.institute.includes("IGDTUW"))).toBe(true);
  });
  it("needs the UGEAC rank for Bihar, never the JEE rank", () => {
    expect(of({ rank: 50, state: "Bihar" }, "bihar")).toEqual([]);
    const b = of({ state: "Bihar", bihar: { rank: 3000, category: "EBC", categoryRank: 900 } }, "bihar");
    expect(b.length).toBeGreaterThan(10);
    expect(b.every((s) => ["OPEN", "EBC"].includes(s.seat))).toBe(true);
    expect(of({ state: "Kerala", bihar: { rank: 100, category: "OPEN", categoryRank: null } }, "bihar")).toEqual([]);
  });
  it("Jharkhand: home seats on the JEE Main rank, BC-I and BC-II as separate lines", () => {
    expect(of({ state: "Kerala" }, "jharkhand")).toEqual([]);
    const s = of({ state: "Jharkhand", rank: 70000, category: "OBC-NCL", branch: "computer science and engineering" }, "jharkhand").filter((x) => x.institute.startsWith("BIT Sindri"));
    expect(new Set(s.map((x) => x.seat))).toEqual(new Set(["OPEN", "BC-I", "BC-II"]));
    expect(d.institutes.map((i) => i[0]).join(" ")).not.toMatch(/\d{7,}/);
  });
  it("Maharashtra: all-India seats for every state, the percentile turned into a rank", () => {
    // COEP computer science, round 4 of 2026: 98.9463580 percentile = about rank 16,211
    expect(of({ rank: 13000 }, "maharashtra").find((s) => s.institute.startsWith("COEP") && s.program === "Computer Science and Engineering")).toMatchObject({ closing: 16211, fit: "clear", quota: "AI" });
    expect(of({ rank: 1_400_000 }, "maharashtra").every((s) => s.closing === 0 || s.closing > 1_200_000)).toBe(true);
  });
  it("keeps architecture apart, and has nothing for JEE Advanced", () => {
    expect(of({ exam: "arch", rank: 500 }, "csab").every((s) => s.program.includes("Bachelor of Architecture"))).toBe(true);
    expect(of({}, "csab").some((s) => s.program.includes("Bachelor of Architecture"))).toBe(false);
    expect(otherSeats(d, { ...q, exam: "advanced" })).toEqual([]);
  });
  it("names no route for a state whose list is in the app (Maharashtra: only its all-India seats are)", () => expect(d.sources.some((s) => s.state && s.state !== "Maharashtra" && s.state in STATE_ROUTES)).toBe(false));
});

describe("remember on this phone", () => {
  const store = new Map<string, string>();
  beforeEach(() => {
    store.clear();
    vi.stubGlobal("localStorage", { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => store.set(k, v), removeItem: (k: string) => store.delete(k) });
  });
  it("keeps the form per student, never the PwD rank, and deletes on request", () => {
    const fd = new FormData();
    for (const [k, v] of [["rank", "25000"], ["state", "Bihar"], ["pwdRank", "120"]]) fd.set(k, v);
    expect(writeRemembered("a", fd)).toBe(true);
    expect(readRemembered("a")).toEqual({ rank: "25000", state: "Bihar" });
    expect([...store.values()].join()).not.toContain("120");
    expect(readRemembered("b")).toBeNull();
    writeRemembered("a", null);
    expect(store.size).toBe(0);
  });
  it("survives a browser that blocks storage", () => {
    vi.stubGlobal("localStorage", { getItem: () => { throw new Error("blocked"); }, setItem: () => { throw new Error("blocked"); } });
    expect([readRemembered("a"), writeRemembered("a", new FormData())]).toEqual([null, false]);
  });
});
