-- 0020: NCERT Exemplar questions (official NCERT publication, official NCERT answers).
-- source = 'exemplar': loaded by scripts/db/load_ncert.mjs from data/processed/exemplar_bank.jsonl (built by
-- scripts/data/exemplar_bank.py). They are approved by the loader because their keys are NCERT's own (rule 5),
-- marked key_status = 'official', and can be withdrawn after student reports (the text was read from the PDF, so a
-- reading mistake is possible) but never by answer statistics. They are practice only: forecasts and line tiers use
-- past papers only. ncert_ref holds the Exemplar reference (book, chapter, question number).

alter table questions drop constraint questions_source_check;
alter table questions add constraint questions_source_check
  check (source in ('pyq', 'generated', 'manual', 'exemplar'));
alter table questions add constraint questions_exemplar_ref_check
  check (source <> 'exemplar' or (ncert_ref is not null and answer is not null));
create index questions_source_idx on questions (source) where source <> 'pyq';
