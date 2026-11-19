-- 0063: the app moved to www.infinitemindai.live (2026-11-19). Point every pg_cron HTTP job at the new domain
-- (the old domain only redirects, and pg_net does not follow redirects). Schedules and active flags are unchanged.
do $$
declare j record;
begin
  for j in select jobid, command from cron.job where command like '%infinitmindai.co.in%' loop
    perform cron.alter_job(j.jobid, command := replace(j.command, 'www.infinitmindai.co.in', 'www.infinitemindai.live'));
  end loop;
  for j in select jobid, command from cron.job where command like '%infinitmindai.co.in%' loop
    perform cron.alter_job(j.jobid, command := replace(j.command, 'infinitmindai.co.in', 'www.infinitemindai.live'));
  end loop;
end $$;
