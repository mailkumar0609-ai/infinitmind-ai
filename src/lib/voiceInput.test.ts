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

import { classifyUtterance } from "./voiceInput";
describe("classifyUtterance", () => {
  it("handles class commands without the tutor", () => {
    expect(classifyUtterance("Can you repeat that?")).toBe("repeat");
    expect(classifyUtterance("phir se boliye")).toBe("repeat");
    expect(classifyUtterance("दोबारा")).toBe("repeat");
    expect(classifyUtterance("wait")).toBe("wait");
    expect(classifyUtterance("रुकिए")).toBe("wait");
    expect(classifyUtterance("I didn't understand")).toBe("unclear");
    expect(classifyUtterance("sir samajh nahi aaya")).toBe("unclear");
    expect(classifyUtterance("you are not clear")).toBe("unclear");
    expect(classifyUtterance("please speak slowly")).toBe("slower");
    expect(classifyUtterance("next")).toBe("next");
    expect(classifyUtterance("yes")).toBe("yes");
    expect(classifyUtterance("हाँ")).toBe("yes");
    expect(classifyUtterance("no")).toBe("no");
    expect(classifyUtterance("nothing")).toBe("nothing");
    expect(classifyUtterance("")).toBe("empty");
  });
  it("sends real subject questions to the tutor", () => {
    expect(classifyUtterance("why is DNA a double helix")).toBe("doubt");
    expect(classifyUtterance("what is the difference between DNA and RNA")).toBe("doubt");
    expect(classifyUtterance("why does replication repeat on the lagging strand")).toBe("doubt");
    expect(classifyUtterance("histone octamer kya hota hai")).toBe("doubt");
    expect(classifyUtterance("nucleosome structure")).toBe("doubt");
  });
});
