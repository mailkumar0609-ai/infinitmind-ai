-- 0035: prediction cache. The score prediction reads each student's last 60 days of tests; the finished prediction is
-- stored here and reused until the student submits a new test (or a day passes). Derived from the student's activity, so
-- consent withdrawal erases it too (erase_student_activity below). Server only: the service role reads and writes it.

create table prediction_cache (
  student_id uuid primary key references auth.users(id) on delete cascade,
  computed_at timestamptz not null default now(),
  latest_attempt_at timestamptz,
  payload jsonb not null
);
alter table prediction_cache enable row level security;
revoke all on prediction_cache from anon, authenticated;


-- Consent withdrawal also erases the cached prediction (the rest of the function is unchanged from 0028).
create or replace function erase_student_activity(p_student uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  n jsonb := '{}'::jsonb;
  k int;
begin
  delete from attempts where student_id = p_student;            get diagnostics k = row_count; n := n || jsonb_build_object('attempts', k);
  delete from mock_results where student_id = p_student;        get diagnostics k = row_count; n := n || jsonb_build_object('mock_results', k);
  delete from concept_mastery where student_id = p_student;     get diagnostics k = row_count; n := n || jsonb_build_object('concept_mastery', k);
  delete from line_reviews where student_id = p_student;        get diagnostics k = row_count; n := n || jsonb_build_object('line_reviews', k);
  delete from line_mastery where student_id = p_student;        get diagnostics k = row_count; n := n || jsonb_build_object('line_mastery', k);
  delete from daily_missions where student_id = p_student;      get diagnostics k = row_count; n := n || jsonb_build_object('daily_missions', k);
  delete from agent_events where student_id = p_student;        get diagnostics k = row_count; n := n || jsonb_build_object('agent_events', k);
  delete from prediction_cache where student_id = p_student;   get diagnostics k = row_count; n := n || jsonb_build_object('prediction_cache', k);
  delete from tests where created_for = p_student;              get diagnostics k = row_count; n := n || jsonb_build_object('tests', k);
  delete from ai_usage where student_id = p_student;            get diagnostics k = row_count; n := n || jsonb_build_object('ai_usage', k);
  delete from explanation_reports where student_id = p_student; get diagnostics k = row_count; n := n || jsonb_build_object('explanation_reports', k);
  return n;
end $$;
