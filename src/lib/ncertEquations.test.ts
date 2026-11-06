import { describe, expect, it } from "vitest";
import { eqToken, placeEquations, splitEquations } from "./ncertEquations";

const eqs = { "12.6": { text: "PV = constant", w: 180, h: 29 }, "12.3": { text: "PV = µ RT", w: 1, h: 1 }, "6.1": { text: "K c = [C][D] [A][B]", w: 1, h: 1 } };

describe("placeEquations", () => {
  it("swaps the flattened equation before its number for the image", () => {
    const out = placeEquations("(12.3), we get PV = constant (12.6) i.e., keeping temperature constant.", eqs);
    expect(out).toBe(`(12.3), we get ${eqToken("12.6", "", 180)} i.e., keeping temperature constant.`);
  });
  it("leaves references like Eq. (12.3) alone", () => {
    expect(placeEquations("If we fix µ and T in Eq. (12.3), we get", eqs)).toBe("If we fix µ and T in Eq. (12.3), we get");
  });
  it("matches across different spacing", () => {
    expect(placeEquations("the law of mass action, K c = [C] [D] [A] [B] (6.1) where", eqs)).toBe(`the law of mass action, ${eqToken("6.1", "", 1)} where`);
  });
  it("finds an equation whose PDF text runs on into the next one, and skips a stray symbol", () => {
    const e = { "6.44": { text: "K sp = [M p+ ] x [X q– ] y = (xS) x (yS) y = x x . y y . S (x + y)", w: 1, h: 1 }, "6.46": { text: "S = { K sp ([H + ] + K a )/ K a } 1/2", w: 1, h: 1 } };
    expect(placeEquations("is given by: Ksp = [Mp+]x[Xq– ]y = (xS)x(yS)y (6.44) = xx .", e)).toBe(`is given by: ${eqToken("6.44", "", 1)} = xx .`);
    expect(placeEquations("and S = {Ksp ([H+] + Ka)/Ka}1/2 % (6.46) Thus", e)).toBe(`and ${eqToken("6.46", "", 1)} Thus`);
  });
  it("places an unnumbered display equation by its full text", () => {
    const e = { u3: { text: "2SO 2 (g) + O 2 (g) ⇌ 2SO 3 (g); K c = 1.7 × 10 26", w: 9, h: 1 } };
    expect(placeEquations("For example, 2SO2(g) + O2(g) ⇌ 2SO3(g); Kc = 1.7 × 1026 lies far to the right.", e)).toBe(`For example, ${eqToken("u3", "", 9)} lies far to the right.`);
    expect(placeEquations("No such maths here.", e)).toBe("No such maths here.");
  });
  it("splits text and equations for rendering", () => {
    expect(splitEquations(`we get ${eqToken("12.6", "phy11-ch12", 180)} i.e.`)).toEqual([{ t: "we get " }, { eq: "12.6", chapter: "phy11-ch12", w: 180 }, { t: " i.e." }]);
  });
});
