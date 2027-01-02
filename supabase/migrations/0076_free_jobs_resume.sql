-- Lessons and Hindi run again, on free AI models only (the code refuses to run them on paid credit unless PAID_NIGHT_JOBS=on).
-- They were paused on 2026-11-09 to save the paid credit.
do $$
declare r record;
begin
  for r in select jobid from cron.job where jobname in ('lessons-at-night', 'translate-at-night') loop
    perform cron.alter_job(r.jobid, active := true);
  end loop;
end $$;
