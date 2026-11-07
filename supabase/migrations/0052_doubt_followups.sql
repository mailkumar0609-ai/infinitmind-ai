-- 0052: Doubt follow-up agent (src/lib/agents/doubtFollowup.ts). When a student's doubt is answered (doubt tutor,
-- step-by-step tutor, photo doubt), the related approved questions are saved; from the next day one of them comes in
-- the daily mission to check the doubt is really clear. Wrong → one more try two days later. No doubt text is stored
-- (data minimisation): only the chapter and the question ids.
create table if not exists doubt_followups (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references auth.users(id) on delete cascade,
  asked_at timestamptz not null default now(),
  source text not null check (source in ('tutor', 'socratic', 'photo')),
  chapter_id text,
  candidates text[] not null,
  status text not null default 'pending' check (status in ('pending', 'scheduled', 'retry', 'passed', 'failed', 'expired')),
  tries smallint not null default 0,
  due_on date,
  mission_date date,
  question_id text,
  answered_at timestamptz,
  correct boolean
);
create index if not exists doubt_followups_student on doubt_followups (student_id, status);
alter table doubt_followups enable row level security;
create policy "read own doubt follow-ups" on doubt_followups for select to authenticated using (student_id = auth.uid());
