-- 0037: lesson mode. One teaching page per NCERT section (key idea, worked example, NEET trap, 3-question check),
-- written from NCERT (+ Exemplar / OpenStax for depth, credited), generated ahead of time and shared by all students.
-- Saved as draft; approved automatically only when every check passes (rule 4: citations checked in code, worked
-- example and numericals recomputed by code, blind solver agrees with every key, strict checker, NEET-level comparison
-- with 3 real past questions). Students see approved, not withdrawn lessons only. Two reports withdraw a lesson.

create table lessons (
  id uuid primary key default gen_random_uuid(),
  section_id text not null references ncert_sections(id) on delete cascade,
  chapter_id text not null references chapters(id) on delete cascade,
  lang text not null default 'en' check (lang in ('en', 'hi')),
  status text not null default 'draft' check (status in ('draft', 'approved', 'withdrawn')),
  auto_approved boolean not null default false,
  content jsonb not null,
  sources jsonb not null default '[]'::jsonb,
  checks jsonb not null default '{}'::jsonb,
  model text,
  prompt_version text not null,
  reports int not null default 0,
  withdrawn_at timestamptz,
  created_at timestamptz not null default now(),
  unique (section_id, lang, prompt_version)
);
create index lessons_chapter on lessons (chapter_id, status);
alter table lessons enable row level security;
create policy "students read live lessons" on lessons for select to authenticated
  using (status = 'approved' and withdrawn_at is null);
revoke all on lessons from anon, authenticated;
grant select on lessons to authenticated;

create table lesson_reports (
  lesson_id uuid not null references lessons(id) on delete cascade,
  student_id uuid not null references auth.users(id) on delete cascade,
  note text check (char_length(note) <= 300),
  at timestamptz not null default now(),
  primary key (lesson_id, student_id)
);
alter table lesson_reports enable row level security;
revoke all on lesson_reports from anon, authenticated;

-- One report per student; the second distinct report withdraws the lesson. Returns the report count.
create function report_lesson(p_lesson uuid, p_student uuid, p_note text)
returns int language plpgsql security definer set search_path = public as $$
declare n int;
begin
  insert into lesson_reports (lesson_id, student_id, note)
  values (p_lesson, p_student, left(nullif(trim(coalesce(p_note, '')), ''), 300))
  on conflict do nothing;
  select count(*) into n from lesson_reports where lesson_id = p_lesson;
  update lessons
     set reports = n,
         withdrawn_at = case when n >= 2 then coalesce(withdrawn_at, now()) else withdrawn_at end,
         status = case when n >= 2 then 'withdrawn' else status end
   where id = p_lesson;
  return n;
end $$;
revoke execute on function report_lesson(uuid, uuid, text) from public, anon, authenticated;
grant execute on function report_lesson(uuid, uuid, text) to service_role;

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
  delete from lesson_reports where student_id = p_student;      get diagnostics k = row_count; n := n || jsonb_build_object('lesson_reports', k);
  return n;
end $$;
revoke execute on function erase_student_activity(uuid) from public, anon, authenticated;
grant execute on function erase_student_activity(uuid) to service_role;
