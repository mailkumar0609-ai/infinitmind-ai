-- 0046: worked solutions are written ahead of time (src/app/api/agent/solutions) every 10 minutes AT NIGHT
-- (UTC 18:00–00:59 = IST 23:30–06:29), so the batch never competes with students' own AI help during the day; a rate
-- limit just ends a run and the next one continues. When every live Physics and Chemistry question has a solution the
-- job finds nothing to do and costs nothing. Same Vault token as the outreach job (0044).
select cron.schedule(
  'solutions-at-night',
  '2-59/10 18-23,0 * * *',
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
