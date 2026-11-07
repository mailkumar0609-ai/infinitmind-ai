-- 0049: the night AI jobs start after midnight IST (00:32–06:32) instead of 23:32, so all their calls fall on one
-- India date and the daily allowance (NIGHT_AI_CALLS, src/lib/llmBudget.ts) caps them per night. With 0046/0047 they
-- used up Gemini's free daily quota (263 calls on 7 Nov), which made the 06:49 question writer fail.
select cron.alter_job((select jobid from cron.job where jobname = 'solutions-at-night'), schedule := '2-59/10 19-23,0 * * *');
select cron.alter_job((select jobid from cron.job where jobname = 'diagrams-at-night'), schedule := '7-59/10 19-23,0 * * *');
