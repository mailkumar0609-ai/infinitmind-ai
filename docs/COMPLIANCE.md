# Content sources, copyright and data protection: audit (Oct 25 2026)

This is the founder's checklist before a public launch. It is **not legal advice**. Items marked "lawyer" need an
Indian IP / data-protection lawyer.

## 1. Where every piece of content comes from

| Content | Where it comes from | Shown to students? | Risk | Done / to do |
|---|---|---|---|---|
| Past-paper question text (Biology 2007–2026, Physics/Chemistry 1988–2026) | The official NEET/AIPMT papers. The text was extracted from **coaching-institute compilations**: "solution-format" PDFs for 2007–2025, ExamGOAL PDFs for 1988–2006 and 2026, and the MTG chapter-wise book for Biology cross-checks. | Yes | **Medium–high.** The questions belong to NTA/CBSE, but our copies came through the coaching PDFs, which CLAUDE.md rule 6 does not allow as sources. The legal status of reusing exam questions in a paid product is unsettled. | Coaching solutions, explanations and layouts are not stored; only the stem, options and key are kept. **To do:** re-extract from NTA/CBSE originals (papers and keys from nta.ac.in, cbse.gov.in). Lawyer: whether past NEET questions can be used in a paid app. |
| Answer keys | The keys printed in those compilations, not official keys. | Yes (marking) | **High** for accuracy. A wrong key marks every student wrong. | 57 keys are disputed and not used for marking. A blind re-solve of the 391 live Physics/Chemistry questions from 2016 on found 4 disputed and 16 broken (taken back). `nta_key_pdf.py` + `official_keys.py` are ready. **To do:** attach the NTA/CBSE final keys and run them. |
| Diagram images for 47 questions (`public/diagrams/`) | Cropped from the coaching compilation PDFs. | Yes | **Medium.** The pictures are the coaching publisher's reproductions. | **To do:** re-crop from the official papers, or redraw. |
| MTG chapter-wise book (`book_mtg_1988_2020_questions.jsonl`) | A commercial book. | **No.** It is used offline only: years, tags and key cross-checks. | Low. The extract was never committed (checked: no commit on any branch contains it). | **Done 2026-10-25:** it lives only in the gitignored `data/private/` (or `MTG_BOOK_FILE`); the offline scripts read it through `scripts/data/private_files.py` and stop with a message when it is missing. Only derived tags, dates, `book_mtg_matches.json` (ids) and `mtg_crosscheck.csv` are committed. |
| NCERT textbook text: ~6,900 Biology, ~10,000 Physics and ~8,300 Chemistry lines; NCERT search; line cards | NCERT PDFs from ncert.nic.in. | **Yes, in full**, line by line. | **High.** In April 2024 NCERT warned publishers that reproducing its textbooks, or any part of them, needs NCERT's permission (Copyright Act 1957). A paid app that shows the whole book is the case it describes. | **Founder/lawyer:** write to NCERT's Publication Division (pd.ncert@nic.in / secy.ncert@nic.in) for permission. Ready since Oct 25 2026: set `NCERT_TEXT_MODE=extract` to launch without permission (lines cut to 30 words, the chapter reader shows only exam-relevant lines, search shows a window around the match) and every NCERT page links to the chapter PDF on ncert.nic.in. Lawyer: whether this extract mode is enough. |
| NCERT Exemplar problems (practice bank; p-Block reading text) | NCERT Exemplar PDFs. | Yes | High (NCERT, same as above). | Same request to NCERT. |
| Lab manual notes (`data/raw/lab_manual/`) | Our own notes made from the NCERT Lab Manual. | Yes | Low–medium. They are our wording, but they follow NCERT's structure closely. | Include in the NCERT request. |
| Figure labels (`ncert_figures_bio.jsonl`) | OCR of the NCERT figures. | Yes, with the paragraph. | High (NCERT). | Same request. Labels are marked as machine-read. |
| Generated questions and cards | Written by Claude, checked by the quality gate. | Yes (only if approved) | Low (original content). The risk is accuracy, not copyright. | Student reports and answer statistics withdraw bad items automatically. A teacher spot-check is still needed. |
| Source-trace labels, forecasts | Our own analysis. | Forecast pages | Low | All wording says "high-probability topics". |

## 2. Data protection (DPDP Act 2023 and DPDP Rules 2025)
- The DPDP Rules were notified on 14 Nov 2025. Most duties apply **18 months later (about May 2027)**. That includes
  Rule 10: *verifiable* consent from a parent or guardian before processing a child's (under-18) data, using reliable
  identification of the parent (for example DigiLocker).
- What the app does today:
  - It asks for parental consent before tracking an under-18 student.
  - It collects the minimum data.
  - It has a privacy page and account deletion (migration 0021).
- Since migration 0025 (Oct 25 2026), each parent decision records the privacy notice version shown, the parent's
  relation (parent / legal guardian), their declared year of birth (the database refuses anyone under 18), and a
  hash of the IP address and the browser. Every request, decision, withdrawal and erasure goes to an append-only
  trail (`consent_events`). The parent gets a confirmation email with the withdrawal link. **Withdrawing consent
  now erases the student's saved tests, answers and progress** (DPDP Act s. 8(7)), not just stops new tracking.
  Tested in `supabase/tests/consent_test.sql`.
- **Gap that remains:** the parent's identity and age are *declared*, and the email link proves they control the
  address. Rule 10 asks for *verifiable* identity and age (for example DigiLocker, which needs registration as a
  requesting entity). Before May 2027: add that check (`verification_method = 'digilocker'` is ready in the
  schema), decide how long consent records are kept after an account is deleted (today they go with the account),
  and have a lawyer review the privacy notice.

## 3. Order of work
1. Answer keys: attach the official NTA/CBSE final keys and run `nta_key_pdf.py` → `official_keys.py` for each paper
   (the biggest accuracy risk).
2. NCERT permission request (founder). Until it is answered, decide whether the launch shows full NCERT text.
3. Re-extract past papers and diagrams from NTA/CBSE originals; remove the MTG book file from the repo.
4. Lawyer review: past-question use, NCERT use, the DPDP consent flow and the privacy notice.

## Sources
- [NCERT warns publishers against copyright infringement (Careers360, Apr 2024)](https://news.careers360.com/ncert-warns-publishers-against-copyright-infringement-of-school-textbooks-educational-materials/amp)
- [DPDP Rules 2025: key highlights (SCC Online, Dec 2025)](https://www.scconline.com/blog/post/2025/12/26/digital-personal-data-protection-rules-2025-key-highlights/)
