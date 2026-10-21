# Paper extraction tools (S2)

One-off tools used to extract Biology PYQs from the 2007–2026 solution-format PDFs into
`data/processed/biology_2007_2025.jsonl`. Kept for reproducibility; not part of the app.

- `extract.py`, `extract2.py`, `parse.py`, `normalize.py`, `finalize.py` — text-layer PDFs → question records
- `ocr.sh`, `crop_ocr.py`, `parse_ocr.py`, `ocr_norm.py`, `ocr_manual.json` — scanned PDFs (2023–2025): border crop, Tesseract, parse
- `crop_q.py`, `chunks.py` — figure crops for diagram questions (`public/diagrams/`)
- `classify.py`, `qa.py`, `audit_list.py`, `*.json` — style tags, QA checks, review-queue decisions
- Only the exam questions and official/verified answers are kept; coaching solutions are never stored (CLAUDE.md rule 6).

The chapterwise-book extractor lives in `scripts/data/extract_chapterwise_book.py`.
