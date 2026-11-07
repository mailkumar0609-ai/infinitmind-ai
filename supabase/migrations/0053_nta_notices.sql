-- 0053: NTA updates watcher (src/lib/agents/ntaWatch.ts). Notices read from the official NEET site twice a day; new
-- important ones are pushed to students and shown on Today. Public information: signed-in users may read it.
create table if not exists nta_notices (
  url text primary key,
  title text not null,
  published_on date,
  category text not null,
  important boolean not null default false,
  first_seen_at timestamptz not null default now(),
  notified_at timestamptz
);
create index if not exists nta_notices_seen on nta_notices (first_seen_at desc);
alter table nta_notices enable row level security;
create policy "signed-in users read NTA notices" on nta_notices for select to authenticated using (true);

select cron.schedule(
  'nta-watch',
  '35 3,11 * * *',
  $$
  select net.http_post(
    url := 'https://www.infinitmindai.co.in/api/agent/nta',
    headers := jsonb_build_object(
      'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'nudge_secret'),
      'Content-Type', 'application/json'
    ),
    body := '{}'::jsonb,
    timeout_milliseconds := 120000
  );
  $$
);
