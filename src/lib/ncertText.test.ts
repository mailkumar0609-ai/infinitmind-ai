import { describe, expect, it } from "vitest";
import { ncertExcerpt, ncertExcerptAround, ncertPdfUrl } from "./ncertText";
import { ncertTextMode } from "@/config/content";

describe("NCERT text switch", () => {
  it("defaults to full text; extract only when asked", () => {
    expect(ncertTextMode({})).toBe("full");
    expect(ncertTextMode({ NCERT_TEXT_MODE: "extract" })).toBe("extract");
    expect(ncertTextMode({ NCERT_TEXT_MODE: "anything" })).toBe("full");
  });
  it("cuts long lines in extract mode only", () => {
    const long = Array.from({ length: 40 }, (_, i) => `w${i}`).join(" ");
    expect(ncertExcerpt(long, "full")).toBe(long);
    const ex = ncertExcerpt(long, "extract");
    expect(ex.split(" ").length).toBe(31); // 30 words + "…"
    expect(ex.endsWith("…")).toBe(true);
    expect(ncertExcerpt("Mitochondria are the sites of aerobic respiration.", "extract")).toBe(
      "Mitochondria are the sites of aerobic respiration.",
    );
  });
  it("links each textbook chapter to its NCERT PDF", () => {
    expect(ncertPdfUrl("bio11-ch05")).toBe("https://ncert.nic.in/textbook/pdf/kebo105.pdf");
    expect(ncertPdfUrl("bio12-ch13")).toBe("https://ncert.nic.in/textbook/pdf/lebo113.pdf");
    expect(ncertPdfUrl("phy11-ch07")).toBe("https://ncert.nic.in/textbook/pdf/keph107.pdf");
    expect(ncertPdfUrl("phy11-ch08")).toBe("https://ncert.nic.in/textbook/pdf/keph201.pdf");
    expect(ncertPdfUrl("phy12-ch09")).toBe("https://ncert.nic.in/textbook/pdf/leph201.pdf");
    expect(ncertPdfUrl("che11-ch07")).toBe("https://ncert.nic.in/textbook/pdf/kech201.pdf");
    expect(ncertPdfUrl("che12-ch06")).toBe("https://ncert.nic.in/textbook/pdf/lech201.pdf");
    expect(ncertPdfUrl("che12-x17")).toBeNull();
  });
  it("centres search extracts on the matching word", () => {
    const text = Array.from({ length: 100 }, (_, i) => (i === 60 ? "glycolysis" : `w${i}`)).join(" ");
    expect(ncertExcerptAround(text, "glycolysis", "full")).toBe(text);
    const ex = ncertExcerptAround(text, "glycolysis", "extract");
    expect(ex).toContain("glycolysis");
    expect(ex.startsWith("… ")).toBe(true);
    expect(ex.replace(/…/g, "").trim().split(/\s+/).length).toBe(30);
  });
});
