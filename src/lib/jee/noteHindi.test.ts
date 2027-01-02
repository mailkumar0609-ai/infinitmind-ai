import { describe, expect, it } from "vitest";
import { JEE_NOTES } from "@/content/jee";
import { checkTranslation } from "@/lib/agents/translator";
import { hindiNote, noteItems } from "./noteHindi";

const n = JEE_NOTES[0];
describe("JEE notes in Hindi", () => {
  it("names every line once, over all notes", () => {
    const ids = JEE_NOTES.flatMap(noteItems).map((i) => i.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids.length).toBeGreaterThan(2000);
  });
  it("waits until nine in ten lines are ready; what is missing stays English", () => {
    const reading = noteItems({ ...n, practice: [] });
    const some = new Map(reading.slice(0, 3).map((i) => [i.id, "हिन्दी"]));
    expect(hindiNote(n, some)).toBeNull();
    const all = new Map(reading.map((i) => [i.id, `हि ${i.text}`]));
    all.delete(`${n.chapterId}:t0`);
    const h = hindiNote(n, all)!;
    expect(h.asks.startsWith("हि ")).toBe(true);
    expect(h.traps[0]).toBe(n.traps[0]);
    expect(h.practice).toEqual(n.practice); // no Hindi for the questions yet: whole question in English
  });
  it("never changes a key", () => {
    const all = new Map(noteItems(n).map((i) => [i.id, `हि ${i.text}`]));
    const h = hindiNote(n, all)!;
    expect(h.practice.map((p) => p.key)).toEqual(n.practice.map((p) => p.key));
    expect(h.practice[0].q.startsWith("हि ")).toBe(true);
  });
  it("a changed formula is refused", () => {
    const en = "The range is $R = \\frac{u^2}{g}$ when the angle is right.";
    expect(checkTranslation(en, "जब कोण सही हो तब परास $R = \\frac{u^2}{g}$ होता है।")).toBeNull();
    expect(checkTranslation(en, "जब कोण सही हो तब परास $R = \\frac{g}{u^2}$ होता है।")).toBe("formula changed");
  });
});
