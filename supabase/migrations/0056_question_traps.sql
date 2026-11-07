-- 0056: the NEET mistake map. For every approved past question: the idea it tests and, for each wrong option, the
-- misunderstanding that makes a student pick it ("confuses C3 with C4 plants"). Written by AI from the question, its
-- official key and its NCERT lines, checked by code and by a second AI (src/lib/agents/trapTagger.ts). The answer key is
-- never changed; a question whose traps fail a check stays untagged. Used by the report ("why (B) was tempting"),
-- mock post-mortems, and later the AI teacher.
create table if not exists question_traps (
  question_id text primary key references questions(id) on delete cascade,
  answer char(1) not null,
  idea text,
  traps jsonb,
  status text not null check (status in ('approved', 'failed')),
  why text,
  model text,
  created_at timestamptz not null default now()
);
create index if not exists question_traps_status on question_traps (status);
alter table question_traps enable row level security;
create policy "read approved traps" on question_traps for select to authenticated using (status = 'approved');

-- traps and ideas can be shown in Hindi too
alter table translations drop constraint if exists translations_kind_check;
alter table translations add constraint translations_kind_check check (kind in ('question', 'option', 'solution', 'sheet', 'line', 'trap'));

-- night runs: every 10 minutes from 00:36 to 06:36 IST (19:06–00:56 UTC), a few calls each
select cron.schedule(
  'traps-at-night',
  '6-59/10 19-23,0 * * *',
  $$
  select net.http_post(
    url := 'https://www.infinitmindai.co.in/api/agent/traps',
    headers := jsonb_build_object(
      'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'nudge_secret'),
      'Content-Type', 'application/json'
    ),
    body := '{}'::jsonb,
    timeout_milliseconds := 290000
  );
  $$
);
