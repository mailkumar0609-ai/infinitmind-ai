import { describe, expect, it } from "vitest";
import { classify, newNotices, parseNotices } from "./ntaWatch";

// shape copied from neet.nta.nic.in (7 Nov 2026)
const HTML = `
<a href="https://cdnbbsr.s3waas.gov.in/s37bc/uploads/2026/02/202602231394640855.pdf" tabindex="-1">Information Bulletin</a>
<li><a download href="https://cdnbbsr.s3waas.gov.in/s37bc/uploads/2026/06/20260620280669824.pdf" title="download" >NEET (UG) 2026- Examination on 21st June 2026- Download of Admit cards</a></li>
<li><a download href="https://cdnbbsr.s3waas.gov.in/s37bc/uploads/2026/07/20260716477215762.pdf" title="download" >Press Release for NEET (UG) &#8211; 2026 Results (21st June 2026)</a></li>
<li><a download href="https://cdnbbsr.s3waas.gov.in/s37bc/uploads/2026/06/202606071045836990.pdf" title="download" >Advance Intimation of Examination City for the Applicants of NEET (UG)-2026</a></li>
<li><a href="https://some-coaching.example.com/neet-2027-dates.pdf">NEET 2027 registration dates leaked!!</a></li>
<li><a download href="https://cdnbbsr.s3waas.gov.in/s37bc/uploads/2026/06/20260620280669824.pdf">NEET (UG) 2026- Examination on 21st June 2026- Download of Admit cards</a></li>`;

describe("NTA updates watcher", () => {
  it("reads official notices only, with the date from the file name; no duplicates", () => {
    const n = parseNotices(HTML);
    expect(n.map((x) => x.publishedOn)).toEqual(["2026-06-20", "2026-07-16", "2026-06-07"]);
    expect(n[0]).toMatchObject({ category: "admit_card", important: true });
    expect(n[1].title).toBe("Press Release for NEET (UG) – 2026 Results (21st June 2026)");
    expect(n.some((x) => x.url.includes("coaching"))).toBe(false);
  });
  it("classifies what matters to students; press releases and refunds are listed but not pushed", () => {
    expect(classify("Press Release for NEET (UG) – 2026 Results")).toMatchObject({ category: "result", important: false });
    expect(classify("Advance Intimation of Examination City for the Applicants")).toMatchObject({ category: "city", important: true });
    expect(classify("Online Submission of Application Form for NEET (UG) 2027")).toMatchObject({ category: "registration", important: true });
    expect(classify("Opening of Correction Window for NEET (UG) 2027")).toMatchObject({ category: "correction", important: true });
    expect(classify("Provisional Answer Keys for NEET (UG) – 2026")).toMatchObject({ category: "answer_key", important: true });
    expect(classify("Regarding Refund of Examination Fee")).toMatchObject({ important: false });
    expect(classify("Advisory for Candidates Regarding Dress Code")).toMatchObject({ category: "advisory", important: false });
  });
  it("first run learns what is already there (no flood); later only new ones", () => {
    const n = parseNotices(HTML);
    expect(newNotices(n, new Set(), true)).toEqual([]);
    expect(newNotices(n, new Set([n[0].url, n[1].url]), false).map((x) => x.category)).toEqual(["city"]);
  });
});
