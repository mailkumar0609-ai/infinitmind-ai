# Where NEET questions come from (2015–2026)

Every question from NEET 2015 to NEET 2026 was traced back to its source: 2,298 questions in all, covering Physics,
Chemistry and Biology, the NEET 2026 paper and the 2026 re-exam. The aim was to learn how the question setter works and
use that to improve the reading order. The data is in `data/analysis/source_trace/` and the scripts are in
`scripts/analysis/` (see the README there).

## Method
- For each question, candidates were found automatically (TF-IDF on words and characters):
  - the closest NCERT line and paragraph;
  - the closest NCERT exercise, worked example or intext question;
  - the closest NCERT Exemplar problem;
  - the closest earlier past-paper question (1988 onwards).
- Each question then got one source label, judged from those candidates. Claude (AI) did the labelling, year by year,
  with no second reviewer:

  | Code | Source |
  |---|---|
  | N | A fact stated in an NCERT line |
  | T | An NCERT table, figure or box |
  | C | An NCERT concept applied (a numerical or a reasoning step) |
  | E | Almost the same as an NCERT exercise, example or intext question |
  | X | Almost the same as an NCERT Exemplar problem |
  | R | Almost a repeat of an earlier NEET/AIPMT question |
  | D | NCERT content that has since been removed (the old book) |
  | O | Beyond NCERT (for example the lab manual) |

  Extra flags: `+r` means an earlier paper asked the same fact in another form, `+x` means Exemplar covers it, and
  `+e` means an NCERT exercise covers it.
- "Book problem" below means an NCERT exercise, worked example, intext question or NCERT Exemplar problem.

## What the setter does

| Subject, years | NCERT text (N+T) | Concept applied (C) | Near-copy of a book problem (E+X) | Linked to any book problem | Repeat (R) | Linked to any past paper | Removed NCERT (D) | Beyond NCERT (O) |
|---|---|---|---|---|---|---|---|---|
| Biology 2015–19 | 63% | 7% | 3% | 32% | 5% | 28% | 14% | 8% |
| Biology 2020–23 | 72% | 4% | 3% | 46% | 8% | 36% | 12% | 0% |
| Biology 2024–26 | 83% | 4% | 5% | 25% | 7% | 18% | 1% | 0% |
| Chemistry 2015–19 | 28% | 35% | 7% | 25% | 3% | 10% | 25% | 1% |
| Chemistry 2020–23 | 32% | 29% | 3% | 28% | 3% | 7% | 33% | 0% |
| Chemistry 2024–26 | 30% | 55% | 4% | 23% | 0% | 5% | 7% | 4% |
| Physics 2015–19 | 11% | 73% | 8% | 21% | 3% | 7% | 5% | 0% |
| Physics 2020–23 | 14% | 69% | 13% | 29% | 3% | 6% | 1% | 0% |
| Physics 2024–26 | 16% | 68% | 13% | 25% | 1% | 4% | 1% | 1% |

1. **The book is almost the whole source.** 98% of questions trace to NCERT (the current or the older book) or to an
   earlier paper. From 2020, Biology had no questions from beyond NCERT. "Beyond NCERT" now means mostly the
   Chemistry lab manual (salt analysis, titration, Mohr's salt), which came in with the 2024 syllabus.
2. **Removed content stopped appearing in 2024.** Until 2023, about 1 in 3 Chemistry questions came from chapters
   that are now removed (p-block, solid state, surface chemistry, metallurgy, polymers). The same was true of about
   1 in 8 Biology questions (digestion, cockroach, food production, eye and ear). From 2024 the share is 1–7%.
3. **Biology = NCERT lines.** From 2024, 83% of Biology questions test a fact stated in an NCERT line, table or
   figure. Repeats come in two kinds:
   - Exact repeats ("R", 5–17% a year, highest in 2023). Their median gap is 6 years, and 21% repeat a paper from
     1–2 years earlier.
   - The same fact asked in a new form ("+r"). This was 20–30% a year until 2023 and has dropped since (7–19%).
4. **Chemistry has moved to applied concepts.** The applied-concept share (C) went from about 30% to 55% from 2024.
   The NCERT Exemplar is used heavily: it covers 20–29% of Chemistry questions most years, and some are copied almost
   word for word:
   - 2015: gadolinium, oxide ion;
   - 2016: CaC₂;
   - 2017: order of basic strength;
   - 2023: nucleosides, N₂ molecular orbitals;
   - 2024: quantum numbers.
5. **Physics = NCERT problems with new numbers.** About 7 in 10 Physics questions are applied concepts. About 1 in 8
   is nearly an NCERT exercise, worked example or Exemplar problem; in the 2026 main paper it was 1 in 6. Examples:
   - 2023: an EM wave with amplitude 48 V/m;
   - 2024: a telescope with 140 cm and 5 cm lenses;
   - 2026: an Ar/Cl₂ flask, a travelling wave, a heater supplying 100 W, a rectangular loop with a cut, and
     Example 2.9.

   The 2026 re-exam was the exception: it was JEE-style and had almost no book copies.
6. **The framing changed, not the content.** In 2015–2019, 8 in 10 questions were "direct" one-liners. From 2023 about
   half are match-the-list, two-statement, assertion–reason, multi-statement or arrange-in-order questions. Biology
   peaked at 30% match questions in 2024. The facts asked stay the same; they are packed several to a question. This
   is why a "+r" question often looks new.
7. **Paragraphs come back more than lines.** Among Biology fact questions since 2022, 32–37% hit an NCERT paragraph
   tested in an earlier year since 2015. Only 9–21% hit the exact same line again.
8. **Chapter weight is only loosely stable.** The correlation of chapter shares between consecutive years is
   0.2–0.8, and the mean of all prior years predicts the next year at about 0.5. Chapter rotation alone is a weak
   forecast; the line and paragraph history is stronger.

## What changed in the forecast
- New signal: **book problems per NCERT paragraph** (`scripts/forecast/book_signal.py`). There are 8,557 problems
  from NCERT exercises, examples, intext questions and the NCERT Exemplar (`data/processed/book_questions.jsonl`).
  The books don't change from year to year, so using this signal in a backtest doesn't peek at the answers.
- The line model is now `a·line + b·paragraph + c·section past-paper density + g·book density`. The weight `g` is
  chosen on 2017–2021 only. The pipeline promotes the new model only if it beats the current one on 2022–2026.
- Results on the 2022–2026 papers, which were never used for tuning. Each figure is the share of questions whose NCERT
  line was inside the reading list:

| Subject | Top 10% of NCERT, before → after | Top 25%, before → after | Top 50%, before → after | Years improved (at 25%) |
|---|---|---|---|---|
| Physics | 49% → 52% | 56% → **62%** | 69% → 76% | 4 of 5 |
| Chemistry | 33% → 35% | 53% → **55%** | 70% → 75% | 4 of 5 |
| Biology | 30% → 30% | 52% → 52% | 75% → 75% | weight chosen = 0 (no gain) |

- **Tried, not adopted:** shorter or longer recency (half-life 4 or 16 instead of 8). The effect was within ±1–2
  points, which is noise. In Biology, the book signal adds nothing on top of the past-paper history: the paragraphs
  the books test are the ones NEET has already tested.

## For students (wording: high-probability topics, not "questions that will come")
- Physics: solve every NCERT exercise, worked example and Exemplar problem. Changed numbers on the same problem are
  the most common Physics question.
- Chemistry: solve the NCERT Exemplar; learn the NCERT tables (order of acidity or basicity, pKb, spectrochemical
  series, vitamins); learn the lab-manual tests.
- Biology: read every line of the NCERT paragraphs that were tested before, not only the line that was asked. Then
  practise turning one paragraph into match-the-list and two-statement questions.

## Limits
- The labels are one AI labeller's judgement from similarity candidates, with no second check. Treat percentages as
  ±5 points.
- Some questions in each paper are missing (figure-only or damaged OCR). The Physics papers have 33–47 traced
  questions out of 45–50.
- "Repeat year" is the year of the closest earlier match, so the gaps are approximate.

## Oct 25 2026: closing the gap to 90% (parts 1–4)
Each paper from 2016 to 2026 was predicted using only the papers before it. Coverage means the share of **all** traced
questions of the paper whose NCERT line was inside the reading list. The figures are averages over 2016–2026.

| Subject | Top 10% of NCERT, before → after | Top 25%, before → after | Top 50%, before → after |
|---|---|---|---|
| Physics (learned setter model) | 49% → 47% | 62% → **67%** | 78% → **82%** |
| Chemistry (repaired text + Exemplar p-Block) | 31% → **35%** | 42% → **50%** | 56% → **66%** |
| Biology | 24% → 24% | 43% → 43% | 62% → 62% |

For the most recent papers (2024–2026), the reading needed to cover 90% of the paper is:
- **Physics:** 55–65% of NCERT. In the 2022–2026 backtest on linked questions, the top half of NCERT held 90%.
- **Chemistry:** 69% for 2026; 90% was not reached for 2025.
- **Biology:** 77–78% of NCERT.

1. **Learned setter model.** `scripts/forecast/setter_model.py` is a LightGBM ranking of lines built from repeat
   history at four levels (line, paragraph, section, chapter), with three recency weightings. It also uses the time
   since a line was last asked, the book problems near it, and what kind of line it is. It helps Physics; for Chemistry
   and Biology it is about the same as the current mix. The pipeline uses it only where it beats the mix by 1 point.
   It is live for Physics (`line-setter-v1-physics`).
2. **Chemistry text repaired.** Chemistry 11 unit 4 (Chemical Bonding) and unit 8 (Organic Chemistry basics) had
   scrambled text: the PDF font shifts some character codes by 29 (`7he` = "The", `eleFtrons` = "electrons").
   - Units 4 and 8 went from 170 and 69 readable lines to about 500 and 450.
   - The fix in `ncert_sections_pc.py` also stopped the older decoder from damaging formulas (`SN2`, `[H2O]`, `BF3`,
     `Hg2+`).
   - p-Block Groups 13–14 and 15–18 are in the NEET syllabus but not in the books. They now read the NCERT Exemplar
     units instead (`exemplar_sections_pc.py`), which adds 133 Chemistry questions that now link to readable text.
   - Still missing: the practical-chemistry lab manual. The NCERT site could not be reached from here.
3. **Predicting paragraphs instead of lines was tested and not adopted.** Whole paragraphs cost more reading than the
   lines that get asked. With the same reading budget, the paragraph model covered less in every subject: Physics 55%
   vs 67% at 25% of NCERT.
4. **Biology did not improve.** About half of each Biology paper comes from lines never asked before, and nothing
   tried so far predicts which of those lines will be used.

## Oct 25 2026: Biology never-asked lines
Where each 2022–2026 Biology question's NCERT line stood before that exam (516 linked questions):

| Where the line stood before that exam | Share of questions |
|---|---|
| The line itself had been asked | 40% |
| New line, but its paragraph had been asked | 40% |
| New paragraph, but its section had been asked | 13% |
| Section never asked | 7% |

- Paragraphs asked before 2026 make up 59% of NCERT Biology; sections asked before make up 85%.
- **Text model tried:** a model of "what the setter likes to ask" (logistic regression on the wording of each line,
  trained on lines asked in the previous 15 years) was blended with the current model. Results for 2016–2026:
  - Top 25%: no change (43% → 43%).
  - Top 50%: +3 points.
  - Never-asked-line questions inside the top 25%: 26% (161 of 614), the same as reading a random 25%.
- **Conclusion:** which new line of an asked paragraph gets picked looks random to every signal tried (history,
  wording, book problems). The history ceiling is to read every paragraph asked before (59% of NCERT), which covers
  about 80% of questions. Covering 90% of a Biology paper needs about 75–78% of NCERT. Not adopted.
- **Lab manual (practical chemistry):** four Class XII units added as study notes (`data/raw/lab_manual/`): units 6, 9,
  10 and 11. Salt analysis and functional-group tests (lelm107, lelm108, kelm206, kelm207) still need the PDFs; the
  NCERT site blocked the reader.
