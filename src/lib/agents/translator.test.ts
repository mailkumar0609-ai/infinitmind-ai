import { describe, expect, it } from "vitest";
import { batches, checkTranslation, parseBackCheck, parseTranslations, sourceHash, translateRequest } from "./translator";

const EN = "A body of mass 2 kg moves with 5 m s⁻¹. Which of the following is NOT correct?\n(a) KE = 25 J (b) p = 10 kg m s⁻¹";
const HI = "2 kg द्रव्यमान का एक पिंड 5 m s⁻¹ से गति करता है। निम्नलिखित में से कौन-सा सही नहीं है?\n(a) KE = 25 J (b) p = 10 kg m s⁻¹";

describe("Hindi translator checks", () => {
  it("passes a faithful translation", () => {
    expect(checkTranslation(EN, HI)).toBeNull();
  });
  it("catches a changed number, symbol, label or line", () => {
    expect(checkTranslation(EN, HI.replace("25 J", "52 J"))).toBe("numbers changed");
    expect(checkTranslation("CO₂ is fixed by RuBisCO in plants", "पौधों में RuBisCO द्वारा CO2 स्थिर होती है")).toBeNull(); // sub/superscripts count as digits
    expect(checkTranslation("The angle θ is 45° here, measured from the floor", "यहाँ कोण 45° है, जो फर्श से मापा गया है")).toBe("symbols changed");
    expect(checkTranslation(EN, HI.replace("(b)", "(c)"))).toBe("labels changed");
    expect(checkTranslation(EN, HI.replace("\n", " "))).toBe("lines changed");
  });
  it("rejects English left untranslated, and accepts a formula kept as it is", () => {
    expect(checkTranslation("Mitochondria are the powerhouse of the cell", "Mitochondria are the powerhouse of the cell")).toBe("not Hindi");
    expect(checkTranslation("H₂SO₄", "H₂SO₄")).toBeNull();
  });
  it("batches by count and size, parses replies, hashes text", () => {
    const items = Array.from({ length: 30 }, (_, i) => ({ id: String(i), text: "x".repeat(100) }));
    expect(batches(items).map((b) => b.length)).toEqual([12, 12, 6]);
    expect(batches([{ id: "a", text: "x".repeat(3000) }, { id: "b", text: "x".repeat(1000) }]).length).toBe(2);
    expect(parseTranslations('{"t":[{"id":"1","hi":"नमस्ते"},{"id":"9","hi":"x"}]}', ["1", "2"])).toEqual(new Map([["1", "नमस्ते"]]));
    const v = parseBackCheck('{"c":[{"id":"1","same":true},{"id":"2","same":false,"why":"negation lost"}]}', ["1", "2", "3"]);
    expect([v.get("1"), v.get("2"), v.get("3")]).toEqual([null, "negation lost", "not checked"]);
    expect(sourceHash("abc")).toBe(sourceHash("abc"));
    expect(sourceHash("abc")).not.toBe(sourceHash("abd"));
    expect(translateRequest([{ id: "1", text: "x" }], "question").system).toContain("NTA Hindi paper");
  });
});
