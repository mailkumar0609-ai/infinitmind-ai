-- 0058: the lesson library (AI teacher class content) written at night, one lesson per run, every 10 minutes from
-- 00:38 to 06:38 IST (19:08–00:58 UTC), inside LESSON_NIGHT_CALLS (src/lib/agent/lessonServer.ts).
select cron.schedule(
  'lessons-at-night',
  '8-59/10 19-23,0 * * *',
  $$
  select net.http_post(
    url := 'https://www.infinitmindai.co.in/api/agent/lessons',
    headers := jsonb_build_object(
      'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'nudge_secret'),
      'Content-Type', 'application/json'
    ),
    body := '{}'::jsonb,
    timeout_milliseconds := 290000
  );
  $$
);
