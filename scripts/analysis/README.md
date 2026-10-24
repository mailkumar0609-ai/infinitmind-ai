# Source trace: where NEET questions come from

This is a one-off study, not part of the pipeline. The findings are in `docs/SETTER_PATTERNS.md`.

Run these in order from the repo root:

1. `book_questions.py`: builds `data/processed/book_questions.jsonl` (NCERT exercises, examples, intext questions,
   NCERT Exemplar problems). It needs the NCERT and Exemplar PDFs on disk:
   - `NCERT_DIR` (default `/home/claude/ncert`) holds `pc/*.pdf`, `k01–k19.txt` and `l01–l13.txt` (Biology text), and
     `exemplar/*.pdf`;
   - Biology Exemplar comes from `data/raw/exemplar/`.

   The PDFs stay out of git. The output is committed, because the pipeline uses it through
   `scripts/forecast/book_signal.py`.
2. `source_trace.py`: writes `data/analysis/source_trace/trace.jsonl`, with the closest NCERT line and paragraph,
   exercise, Exemplar problem and earlier paper question for each 2015–2026 question.
3. `review_sheets.py` and `review_sheets_pc.py`: write the review sheets (`review/`, `pc/`) used for labelling.
4. `parse_labels.py`: reads the hand labels (`labels/<year>_<subject>.txt`, codes in `docs/SETTER_PATTERNS.md`) and
   writes `labels.json`.
5. `setter_patterns.py`: computes the yearly tables (source mix, framing, repeat gaps, chapter stability, paragraph
   reuse) and writes `patterns.json`.

`trace.jsonl`, `cand.jsonl`, `auto.json` and the sheets are rebuilt by steps 2–3 and are not committed. The labels,
`labels.json` and `patterns.json` are committed.
