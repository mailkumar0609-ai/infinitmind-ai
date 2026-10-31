-- 0034: trap tags for past-paper questions (src/lib/questionTags.ts). One row per tag: 'negative' (NOT / except /
-- incorrect / false stems) and 'combination' (correct or incorrect combination of statements). The format is already
-- questions.style. Students read the tags of approved questions only; the server writes them.
-- The backfill below uses the same patterns as src/lib/questionTags.ts: change both together.

create table question_tags (
  question_id text not null references questions(id) on delete cascade,
  tag text not null check (tag in ('negative', 'combination')),
  primary key (question_id, tag)
);
alter table question_tags enable row level security;
create policy "read tags of approved questions" on question_tags for select to authenticated
  using (exists (select 1 from questions q where q.id = question_id and q.status = 'approved'));
revoke all on question_tags from anon, authenticated;
grant select on question_tags to authenticated;

insert into question_tags (question_id, tag)
select id, 'negative' from questions
 where stem_en ~* '(\mexcept\M|\minc(orrect)?\M|\mfalse\M|\mwrong\M|\m(is|are|was|were|does|do|did)\s+not\M|\mnot\s+(correct|true|applicable|involved|a\s+feature)\M)'
on conflict do nothing;

insert into question_tags (question_id, tag)
select id, 'combination' from questions
 where stem_en ~* '(\m(correct|incorrect)\s+(combination|answer\s+pair)\M|\mmatch(ing)?\s+(correctly|the\s+following)\M)'
on conflict do nothing;
