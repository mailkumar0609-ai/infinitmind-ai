# Question data format (JSONL)

Every extracted or written question is one JSON object per line in a `.jsonl` file.
This is the hand-off format between extraction (in chat or Claude Code) and the database.
`scripts/data/questions_to_sql.py` validates it and turns it into SQL for Supabase.

## Fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `id` | string | yes | `<year>_<exam>_<paper>_<set>_q<no>`, e.g. `2016_NEET_main_A_q91`. Use `X` when the set code is unknown; `EG` when the number is the one in an ExamGOAL compilation, not the booklet (subject-wise order, out-of-syllabus questions removed). |
| `source` | string | yes | `pyq`, `generated` or `manual` |
| `year` | int | pyq | Exam year |
| `exam` | string | pyq | `AIPMT`, `NEET`, `NEET-II`, ... as printed |
| `paper` | string | pyq | `main`, `reexam`, `phase2`, ... |
| `set_code` | string or null | pyq | Test booklet code; must match the answer key's code |
| `q_no` | int | pyq | Question number as printed in that booklet |
| `section` | string or null | no | Heading as printed: `Botany`, `Zoology`, `Biology`, `Section B`, ... |
| `subject` | string | yes | `botany` or `zoology` for Biology; `physics` / `chemistry` (past papers, drafts only for now) |
| `stem_en` | string | yes | Question text in English. Keep line breaks of statements / lists as `\n`. |
| `stem_hi` | string or null | no | Hindi text when the paper is bilingual |
| `options_en` | object | yes | `{"A": "...", "B": "...", "C": "...", "D": "..."}` (papers printed as 1–4 are mapped to A–D) |
| `options_hi` | object or null | no | Same shape, Hindi |
| `answer` | string or null | yes | `A`–`D`, `BONUS` for a dropped question, `null` when no matching key |
| `answer_source` | string or null | no | e.g. `NTA final key 2016 code A` |
| `style` | string | yes | `direct`, `assertion-reason`, `statement-based`, `match-the-column`, `multi-statement`, `diagram`, `numerical`, `other` |
| `has_diagram` | bool | yes | |
| `diagram_path` | string or null | no | e.g. `diagrams/2016_NEET_main_A_q91.png` |
| `extraction_confidence` | number 0–1 | no | Extractor's own confidence |
| `needs_review` | bool | yes | `true` when anything is uncertain |
| `review_reason` | string or null | no | Why it needs review |
| `source_file` | string | pyq | Original PDF file name |
| `page` | int or null | no | Page in the PDF (1-based) |
| `ncert_ref` | string or null | generated | Mandatory for generated questions |

## Rules
- Never guess an answer. No matching key (same year, paper and set code) → `answer: null`, `needs_review: true`.
- Text is copied exactly as printed (fix only obvious OCR noise). Chemical formulae and symbols in plain Unicode (H₂O, →, ×).
- A diagram the question depends on → `has_diagram: true`, crop saved, `style: "diagram"` unless another style fits better.
- Questions with `needs_review: true` are imported as `draft`; students only ever see `approved` questions.
