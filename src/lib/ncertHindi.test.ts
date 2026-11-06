import { describe, expect, it } from "vitest";
import { hindiChapterPdf } from "./ncertHindi";

describe("hindiChapterPdf", () => {
  it("maps chapters to NCERT Hindi book files, including part 2 books", () => {
    expect(hindiChapterPdf("bio12-ch05")).toBe("https://ncert.nic.in/textbook/pdf/lhbo105.pdf");
    expect(hindiChapterPdf("phy11-ch12")).toBe("https://ncert.nic.in/textbook/pdf/khph205.pdf");
    expect(hindiChapterPdf("che11-ch06")).toBe("https://ncert.nic.in/textbook/pdf/khch106.pdf");
    expect(hindiChapterPdf("che11-ch07")).toBe("https://ncert.nic.in/textbook/pdf/khch201.pdf");
    expect(hindiChapterPdf("phy12-ch09")).toBe("https://ncert.nic.in/textbook/pdf/lhph201.pdf");
    expect(hindiChapterPdf("che12-ch06")).toBe("https://ncert.nic.in/textbook/pdf/lhch201.pdf");
    expect(hindiChapterPdf("che11-x11")).toBeNull();
  });
});
