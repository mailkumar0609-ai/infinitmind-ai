/**
 * The official NCERT Hindi-medium PDF of a chapter (ncert.nic.in): same chapters, "h" instead of "e" in the book code
 * (kebo1 → khbo1). Part-2 books continue the chapter numbers (as in scripts/ncert/furniture.py). Chapters that are not
 * in the NCERT books (ids with "x") have no PDF.
 */
const PART2_FROM: Record<string, number> = { phy11: 8, che11: 7, phy12: 9, che12: 6 };
const SUBJ: Record<string, string> = { phy: "ph", che: "ch", bio: "bo" };

export function hindiChapterPdf(chapterId: string): string | null {
  const m = chapterId.match(/^(phy|che|bio)(11|12)-ch(\d{2})$/);
  if (!m) return null;
  const [, subj, cls, nn] = m;
  let n = Number(nn);
  let part = 1;
  const from = PART2_FROM[`${subj}${cls}`];
  if (from && n >= from) {
    n -= from - 1;
    part = 2;
  }
  return `https://ncert.nic.in/textbook/pdf/${cls === "11" ? "k" : "l"}h${SUBJ[subj]}${part}${String(n).padStart(2, "0")}.pdf`;
}
