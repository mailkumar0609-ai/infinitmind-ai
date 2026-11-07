-- 0061: NCERT links for past questions the word linker left unlinked, chosen by AI from a code shortlist and confirmed
-- by a second AI (src/lib/agents/lineLinker.ts). linked_by 'ai' (the weekly loader only replaces 'auto' links). Each
-- question is tried once; the result is remembered.
alter table question_lines drop constraint if exists question_lines_linked_by_check;
alter table question_lines add constraint question_lines_linked_by_check check (linked_by in ('auto', 'human', 'generator', 'ai'));

create table if not exists question_link_tries (
  question_id text primary key references questions(id) on delete cascade,
  result text not null check (result in ('linked', 'none', 'rejected')),
  at timestamptz not null default now()
);
alter table question_link_tries enable row level security;
revoke all on question_link_tries from anon, authenticated; -- server only

-- night runs: every 10 minutes from 00:32 to 06:32 IST (19:02–00:52 UTC)
select cron.schedule(
  'links-at-night',
  '2-59/10 19-23,0 * * *',
  $$
  select net.http_post(
    url := 'https://www.infinitmindai.co.in/api/agent/links',
    headers := jsonb_build_object(
      'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'nudge_secret'),
      'Content-Type', 'application/json'
    ),
    body := '{}'::jsonb,
    timeout_milliseconds := 290000
  );
  $$
);
