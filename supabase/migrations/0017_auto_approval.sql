-- 0017: automatic approval with safety nets (founder decision 2026-10-22, CLAUDE.md rule 4).
-- Generated questions and line cards may be approved by automatic checks instead of a person. Every such approval is
-- marked auto_approved, and items are WITHDRAWN automatically (status back to 'draft', so students stop seeing them)
-- when students report them or their answer statistics look wrong. Official past-paper questions are never
-- auto-approved or auto-withdrawn here: their keys follow rule 5 (official keys only).
--
-- content_reports         a student's "report a problem" on a question or card (one per student and item).
-- question_item_stats(n)  answer statistics of approved generated questions with at least n real answers:
--                         share correct, the most chosen wrong option and its share, and discrimination
--                         (mean test score of students who got it right minus those who got it wrong).
--                         Server only.

alter table questions
  add column auto_approved boolean not null default false,
  add column withdrawn_reason text,
  add column withdrawn_at timestamptz;

alter table line_cards
  add column auto_approved boolean not null default false,
  add column withdrawn_reason text,
  add column withdrawn_at timestamptz;

create table content_reports (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references auth.users(id) on delete cascade,
  item_kind text not null check (item_kind in ('question', 'card')),
  item_id text not null,
  reason text not null check (reason in ('wrong_answer', 'unclear', 'typo', 'other')),
  note text check (char_length(note) <= 300),
  created_at timestamptz not null default now(),
  resolved_at timestamptz,
  unique (student_id, item_kind, item_id)
);
create index on content_reports (item_kind, item_id) where resolved_at is null;
alter table content_reports enable row level security;
create policy "read own reports" on content_reports for select to authenticated using (student_id = auth.uid());
-- Inserts go through the server (service role) after the student is checked; no insert policy for students.

create function question_item_stats(p_min int default 30)
returns table (question_id text, n int, p_correct real, top_wrong text, top_wrong_share real, discrimination real)
language sql stable security definer set search_path = public as $$
  with r as (
    select rs.question_id, rs.chosen, q.answer, a.score::real / nullif(a.max_score, 0) as share
      from responses rs
      join attempts a on a.id = rs.attempt_id and a.submitted_at is not null
      join questions q on q.id = rs.question_id and q.source = 'generated' and q.status = 'approved'
     where rs.chosen is not null and q.answer in ('A', 'B', 'C', 'D')
  ), agg as (
    select question_id, count(*) as n, avg((chosen = answer)::int) as p,
           avg(share) filter (where chosen = answer) as mean_right,
           avg(share) filter (where chosen <> answer) as mean_wrong
      from r group by question_id having count(*) >= p_min
  ), wrong as (
    select question_id, chosen, count(*) as c,
           row_number() over (partition by question_id order by count(*) desc, chosen) as rn
      from r where chosen <> answer group by question_id, chosen
  )
  select a.question_id, a.n::int, a.p::real, w.chosen::text, (coalesce(w.c, 0)::real / a.n)::real,
         (a.mean_right - a.mean_wrong)::real
    from agg a left join wrong w on w.question_id = a.question_id and w.rn = 1;
$$;
revoke execute on function question_item_stats(int) from public, anon, authenticated;
grant execute on function question_item_stats(int) to service_role;
