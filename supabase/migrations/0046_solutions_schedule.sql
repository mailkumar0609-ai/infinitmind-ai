-- 0046: worked solutions are written ahead of time (src/app/api/agent/solutions) every 10 minutes until every live
-- Physics and Chemistry question has one (the job then finds nothing to do and costs nothing). Same Vault token as the
-- outreach job (0044). At :02, :12, … so it never starts with the hourly outreach run (:05).
select cron.schedule(
  'solutions-every-10-min',
  '2-59/10 * * * *',
  $$
  select net.http_post(
    url := 'https://www.infinitmindai.co.in/api/agent/solutions',
    headers := jsonb_build_object(
      'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'nudge_secret'),
      'Content-Type', 'application/json'
    ),
    body := '{}'::jsonb,
    timeout_milliseconds := 290000
  );
  $$
);
