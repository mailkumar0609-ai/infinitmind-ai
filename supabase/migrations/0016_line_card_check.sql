-- 0016: pre-check of NCERT line cards (scripts/data/ncert_lines.py + data/processed/line_card_reviews.json).
-- check_ok    true = passed the check, false = flagged, null = not checked. A check is advice only: students still see
--             a card only after a human approves it (status = 'approved', CLAUDE.md rule 4).
-- checked_by  who checked, e.g. 'claude-review-2026-10' (an AI check, not a teacher).
-- check_note  why it was flagged or changed.
-- Students cannot read these columns (column grants from 0013 stay as they are).

alter table line_cards
  add column check_ok boolean,
  add column checked_by text,
  add column check_note text;
create index on line_cards (status, check_ok);
