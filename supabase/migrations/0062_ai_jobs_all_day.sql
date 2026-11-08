-- AI background jobs (lessons, Hindi, mistake map, links, solutions) run all day, not only 00:30-06:20 IST.
-- Reason: the AI key is now paid (no daily free quota to protect), and each job has its own daily call allowance
-- (LESSON/TRANSLATE/TRAP/LINK_NIGHT_CALLS, NIGHT_AI_CALLS), so spend stays bounded. Same minute offsets as before.
do $$
declare r record;
begin
  for r in select jobid, jobname, schedule from cron.job
           where jobname in ('lessons-at-night','links-at-night','solutions-at-night','translate-at-night','traps-at-night')
             and schedule like '%19-23,0 * * *' loop
    perform cron.alter_job(r.jobid, schedule := replace(r.schedule, '19-23,0', '*'));
  end loop;
end $$;
