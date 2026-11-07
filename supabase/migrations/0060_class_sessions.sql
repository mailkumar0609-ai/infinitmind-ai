-- 0060: AI teacher classes in the student's plan. A finished class is recorded (score of its check, marked by code on
-- the server) and its answers count for the NCERT lines they test, like practice (line_mastery, memory model).
create table if not exists class_sessions (
  student_id uuid not null references auth.users(id) on delete cascade,
  section_id text not null references ncert_sections(id) on delete cascade,
  finished_at timestamptz not null default now(),
  correct int not null,
  total int not null,
  primary key (student_id, section_id, finished_at)
);
create index if not exists class_sessions_recent on class_sessions (student_id, finished_at desc);
alter table class_sessions enable row level security;
create policy "read own class sessions" on class_sessions for select to authenticated using (student_id = auth.uid());
revoke insert, update, delete on class_sessions from anon, authenticated;

alter table line_reviews drop constraint if exists line_reviews_source_check;
alter table line_reviews add constraint line_reviews_source_check check (source in ('card', 'question', 'class'));
