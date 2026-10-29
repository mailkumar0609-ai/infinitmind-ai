-- 0028: doubt tutor, NCERT-grounded explanations and the conversational study agent.
--
-- 1. ai_usage: per student per day (India) how many tutor questions, new explanations and agent plans they used, so
--    each has a daily limit (src/config/content.ts). Counts only: the questions themselves are never stored.
--    bump_ai_usage() adds one if the student is under the limit and returns the new count, else -1 (service role).
-- 2. question_explanations: one checked explanation per question and language, shared by all students (generated
--    once, then served from here). `answer` = the key it explains; a key that changes later makes it stale (not
--    served). Students read live (not withdrawn) rows; only the server writes.
-- 3. explanation_reports: one report per student per explanation; the second report withdraws it (rule 4).
-- 4. erase_student_activity() (consent withdrawal, migration 0025) now also erases ai_usage and the student's reports.

create table ai_usage (
  student_id uuid not null references auth.users(id) on delete cascade,
  day date not null,
  tutor int not null default 0,
  explain int not null default 0,
  agent int not null default 0,
  primary key (student_id, day)
);
alter table ai_usage enable row level security;
create policy "student reads own ai usage" on ai_usage for select to authenticated using (student_id = auth.uid());
revoke all on ai_usage from anon, authenticated;
grant select on ai_usage to authenticated;

create function bump_ai_usage(p_student uuid, p_kind text, p_limit int)
returns int language plpgsql security definer set search_path = public as $$
declare
  d date := (now() at time zone 'Asia/Kolkata')::date;
  n int;
begin
  if p_kind not in ('tutor', 'explain', 'agent') then
    raise exception 'invalid kind %', p_kind;
  end if;
  insert into ai_usage (student_id, day) values (p_student, d) on conflict do nothing;
  execute format('update ai_usage set %1$I = %1$I + 1 where student_id = $1 and day = $2 and %1$I < $3 returning %1$I', p_kind)
    into n using p_student, d, p_limit;
  return coalesce(n, -1);
end $$;
revoke execute on function bump_ai_usage(uuid, text, int) from public, anon, authenticated;
grant execute on function bump_ai_usage(uuid, text, int) to service_role;

create table question_explanations (
  id uuid primary key default gen_random_uuid(),
  question_id text not null references questions(id) on delete cascade,
  lang text not null check (lang in ('en', 'hi')),
  answer text not null,
  body text not null,
  sources jsonb not null default '[]'::jsonb,
  model text,
  checked_by text,
  reports int not null default 0,
  withdrawn_at timestamptz,
  created_at timestamptz not null default now(),
  unique (question_id, lang)
);
alter table question_explanations enable row level security;
create policy "students read live explanations" on question_explanations for select to authenticated
  using (withdrawn_at is null);
revoke all on question_explanations from anon, authenticated;
grant select on question_explanations to authenticated;

create table explanation_reports (
  explanation_id uuid not null references question_explanations(id) on delete cascade,
  student_id uuid not null references auth.users(id) on delete cascade,
  note text check (char_length(note) <= 300),
  at timestamptz not null default now(),
  primary key (explanation_id, student_id)
);
alter table explanation_reports enable row level security;
revoke all on explanation_reports from anon, authenticated;

-- A report from this student (once); the second distinct report withdraws the explanation. Returns the report count.
create function report_explanation(p_explanation uuid, p_student uuid, p_note text)
returns int language plpgsql security definer set search_path = public as $$
declare n int;
begin
  insert into explanation_reports (explanation_id, student_id, note)
  values (p_explanation, p_student, left(nullif(trim(coalesce(p_note, '')), ''), 300))
  on conflict do nothing;
  select count(*) into n from explanation_reports where explanation_id = p_explanation;
  update question_explanations
     set reports = n, withdrawn_at = case when n >= 2 then coalesce(withdrawn_at, now()) else withdrawn_at end
   where id = p_explanation;
  return n;
end $$;
revoke execute on function report_explanation(uuid, uuid, text) from public, anon, authenticated;
grant execute on function report_explanation(uuid, uuid, text) to service_role;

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
  delete from tests where created_for = p_student;              get diagnostics k = row_count; n := n || jsonb_build_object('tests', k);
  delete from ai_usage where student_id = p_student;            get diagnostics k = row_count; n := n || jsonb_build_object('ai_usage', k);
  delete from explanation_reports where student_id = p_student; get diagnostics k = row_count; n := n || jsonb_build_object('explanation_reports', k);
  return n;
end $$;
revoke execute on function erase_student_activity(uuid) from public, anon, authenticated;
grant execute on function erase_student_activity(uuid) to service_role;
