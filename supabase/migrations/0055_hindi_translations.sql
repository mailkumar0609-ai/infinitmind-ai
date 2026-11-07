-- 0055: Hindi for content written in English (questions, worked solutions, revision sheets, NCERT lines on a sheet).
-- A text goes live in Hindi only after the code checks (numbers, symbols, labels kept) and a second AI that compares
-- the Hindi with the English and must agree they mean the same (src/lib/agents/translator.ts). The English stays the
-- original: the answer key is never changed and marking never reads the Hindi.
create table if not exists translations (
  kind text not null check (kind in ('question', 'option', 'solution', 'sheet', 'line')),
  ref_id text not null,
  lang text not null default 'hi' check (lang in ('hi')),
  source_hash text not null,
  text text,
  status text not null check (status in ('approved', 'failed')),
  why text,
  model text,
  created_at timestamptz not null default now(),
  primary key (kind, ref_id, lang)
);
alter table translations enable row level security;
create policy "read approved translations" on translations for select to authenticated using (status = 'approved');

-- where a question's Hindi text came from: 'official' (the NTA Hindi paper / written with the question) or 'ai'
alter table questions add column if not exists stem_hi_source text check (stem_hi_source in ('official', 'ai'));
update questions set stem_hi_source = 'official' where stem_hi is not null and stem_hi_source is null;
grant select (stem_hi_source) on questions to authenticated;

-- night translation runs: every 10 minutes from 00:34 to 06:34 IST (19:04–00:54 UTC), a few calls each
select cron.schedule(
  'translate-at-night',
  '4-59/10 19-23,0 * * *',
  $$
  select net.http_post(
    url := 'https://www.infinitmindai.co.in/api/agent/translate',
    headers := jsonb_build_object(
      'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'nudge_secret'),
      'Content-Type', 'application/json'
    ),
    body := '{}'::jsonb,
    timeout_milliseconds := 290000
  );
  $$
);
