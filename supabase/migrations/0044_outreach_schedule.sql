-- 0044: the outreach agent runs every hour (src/app/api/agent/nudge). Supabase pg_cron calls the app with pg_net; the
-- Bearer token is read from Supabase Vault (secret "nudge_secret", created outside migrations so it never sits in the
-- repository; the same value is NUDGE_SECRET in Vercel). At :05 so it never collides with the 06:00 daily job start.
create extension if not exists pg_cron;
create extension if not exists pg_net;

select cron.schedule(
  'outreach-hourly',
  '5 * * * *',
  $$
  select net.http_post(
    url := 'https://www.infinitmindai.co.in/api/agent/nudge',
    headers := jsonb_build_object(
      'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'nudge_secret'),
      'Content-Type', 'application/json'
    ),
    body := '{}'::jsonb,
    timeout_milliseconds := 60000
  );
  $$
);
