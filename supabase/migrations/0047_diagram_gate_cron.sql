-- 0047: original Biology diagram questions from NCERT figures (scripts/ncert/diagram_questions.py, loaded as drafts)
-- pass their image checks at night (src/app/api/agent/diagrams), every 10 minutes from IST 23:35 to 06:35, offset
-- from the solutions job (0046). When no draft is left the job does nothing and costs nothing.
select cron.schedule(
  'diagrams-at-night',
  '7-59/10 18-23,0 * * *',
  $$
  select net.http_post(
    url := 'https://www.infinitmindai.co.in/api/agent/diagrams',
    headers := jsonb_build_object(
      'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'nudge_secret'),
      'Content-Type', 'application/json'
    ),
    body := '{}'::jsonb,
    timeout_milliseconds := 290000
  );
  $$
);
