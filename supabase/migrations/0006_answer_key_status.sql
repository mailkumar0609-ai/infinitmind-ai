-- 0006: answer-key provenance (CLAUDE.md rule 5: never guess an answer key).
-- 1. answer may hold several options when the official final key accepts more than one ('B,C'): any of them
--    earns full marks (src/lib/agents/marker.ts).
-- 2. key_status: 'official'  = matches the NTA/CBSE final key for the same paper and booklet code
--                'published' = from published solutions (coaching / book), not yet checked against an official key
--                'disputed'  = published sources disagree, or the key was settled by our own reasoning.
--                              Not used for marking: the question shows as "not counted" until an official key decides.
--    key_note: why (filled by scripts/data/key_status.py and official_keys.py). Students cannot read either column.

alter table questions drop constraint questions_answer_check;
alter table questions add constraint questions_answer_check
  check (answer ~ '^(BONUS|[ABCD](,[ABCD]){0,3})$');

alter table questions add column key_status text not null default 'published'
  check (key_status in ('official', 'published', 'disputed'));
alter table questions add column key_note text;
create index questions_key_status_idx on questions (key_status) where key_status <> 'published';
