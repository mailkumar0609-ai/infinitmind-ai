import { describe, expect, it } from "vitest";
import { voiceScore } from "./useTeacherVoice";

const v = (name: string, lang: string) => ({ name, lang, localService: true });

describe("teacher voice (Vikram Sir: male)", () => {
  it("prefers a male Indian English voice over a female one", () => {
    expect(voiceScore(v("Microsoft Prabhat Online (Natural) - English (India)", "en-IN"), "en")).toBeGreaterThan(voiceScore(v("Microsoft Neerja Online (Natural) - English (India)", "en-IN"), "en"));
    expect(voiceScore(v("Rishi", "en-IN"), "en")).toBeGreaterThan(voiceScore(v("Veena", "en-IN"), "en"));
  });
  it("still prefers Indian English (even female) over a male US voice", () => {
    expect(voiceScore(v("Veena", "en-IN"), "en")).toBeGreaterThan(voiceScore(v("Daniel", "en-US"), "en"));
  });
  it("Hindi: male Hindi voice first; other languages are never chosen", () => {
    expect(voiceScore(v("Microsoft Madhur - Hindi", "hi-IN"), "hi")).toBeGreaterThan(voiceScore(v("Microsoft Swara - Hindi", "hi-IN"), "hi"));
    expect(voiceScore(v("Ravi", "en-IN"), "hi")).toBe(-1);
  });
  it("reads Android language codes with an underscore", () => {
    expect(voiceScore(v("hi-in-x-hid-local", "hi_IN"), "hi")).toBeGreaterThan(0);
  });
});
