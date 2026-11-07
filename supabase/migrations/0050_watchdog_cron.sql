-- 0050: the Watchdog (src/app/api/agent/watchdog) checks the automation at 08:05, 14:05 and 20:05 IST and alerts the
-- founder about new problems by push and e-mail.
select cron.schedule(
  'watchdog',
  '35 2,8,14 * * *',
  $$
  select net.http_post(
    url := 'https://www.infinitmindai.co.in/api/agent/watchdog',
    headers := jsonb_build_object(
      'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'nudge_secret'),
      'Content-Type', 'application/json'
    ),
    body := '{}'::jsonb,
    timeout_milliseconds := 290000
  );
  $$
);
