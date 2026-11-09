import { describe, expect, it } from "vitest";
import { spokenOption } from "./voiceInput";

describe("spokenOption", () => {
  it("understands letters, numbers and Hindi", () => {
    expect(spokenOption("Option B")).toBe("B");
    expect(spokenOption("C.")).toBe("C");
    expect(spokenOption("I think it is option d")).toBe("D");
    expect(spokenOption("दूसरा")).toBe("B");
    expect(spokenOption("सी")).toBe("C");
    expect(spokenOption("3")).toBe("C");
  });
  it("returns null when unclear", () => {
    expect(spokenOption("")).toBeNull();
    expect(spokenOption("I do not know")).toBeNull();
  });
});
