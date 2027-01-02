-- 0073: work on the limits listed on 2 January 2027 (docs/LIMITS.md).
--  explanation_drafts   solved and equal to the official key, waiting for the second AI model; never shown to students
--  difficulty_source    who set questions.difficulty (0 easy to 1 hard): the generator, or an AI reading the question ('ai')
--  score_predictions    the score range shown to a student, one row a day, so it can be compared with the real result later
--  real_results         the official score a student types in after the exam
--  prediction_record()  how often the range held the real score, as counts only
--  teacher_reviews      a subject teacher's verdict on one piece of content (code link, no account, no student data)
create table explanation_drafts (
  question_id text primary key references questions(id) on delete cascade,
  body text not null check (length(body) between 5 and 4000),
  answer text not null,
  model text not null,
  created_at timestamptz not null default now()
);
alter table explanation_drafts enable row level security;
revoke all on explanation_drafts from anon, authenticated;

alter table questions add column difficulty_source text check (difficulty_source in ('generator', 'ai'));
update questions set difficulty_source = 'generator' where difficulty is not null;
create index questions_to_rate on questions (id) where difficulty is null and status = 'approved';

alter table translations drop constraint translations_kind_check;
alter table translations add constraint translations_kind_check check (kind in ('question', 'option', 'solution', 'sheet', 'line', 'trap', 'note'));

create table score_predictions (
  student_id uuid not null references auth.users(id) on delete cascade,
  exam text not null check (exam in ('neet', 'jee-main', 'jee-advanced')),
  day date not null,
  low smallint not null,
  mid smallint not null,
  high smallint not null,
  max_score smallint not null,
  check (low <= mid and mid <= high and high <= max_score),
  primary key (student_id, exam, day)
);
alter table score_predictions enable row level security;
create policy "read own predictions" on score_predictions for select to authenticated using (student_id = auth.uid());
revoke all on score_predictions from anon, authenticated;
grant select on score_predictions to authenticated;

create table real_results (
  student_id uuid not null references auth.users(id) on delete cascade,
  exam text not null check (exam in ('neet', 'jee-main', 'jee-advanced')),
  exam_date date not null check (exam_date between '2026-01-01' and '2040-12-31'),
  score smallint not null,
  max_score smallint not null check (max_score in (300, 360, 720)),
  created_at timestamptz not null default now(),
  check (score between -max_score / 4 and max_score),
  primary key (student_id, exam, exam_date)
);
alter table real_results enable row level security;
create policy "read own results" on real_results for select to authenticated using (student_id = auth.uid());
create policy "add own result" on real_results for insert to authenticated with check (student_id = auth.uid() and can_track(auth.uid()));
create policy "change own result" on real_results for update to authenticated using (student_id = auth.uid()) with check (student_id = auth.uid() and can_track(auth.uid()));
create policy "delete own result" on real_results for delete to authenticated using (student_id = auth.uid());
revoke all on real_results from anon, authenticated;
grant select, insert, update, delete on real_results to authenticated;

-- The last range shown in the 30 days before the exam against the real score. Counts only, and no split below 10 results.
create function prediction_record() returns table (exam text, results bigint, inside bigint, above bigint, below bigint, mean_gap numeric)
language sql stable security definer set search_path = public as $$
  with pairs as (
    select r.exam, r.score, p.low, p.mid, p.high
    from real_results r
    join lateral (
      select low, mid, high from score_predictions s
      where s.student_id = r.student_id and s.exam = r.exam and s.max_score = r.max_score and s.day < r.exam_date and s.day >= r.exam_date - 30
      order by s.day desc limit 1
    ) p on true
  )
  select exam, count(*),
    case when count(*) >= 10 then count(*) filter (where score between low and high) end,
    case when count(*) >= 10 then count(*) filter (where score > high) end,
    case when count(*) >= 10 then count(*) filter (where score < low) end,
    case when count(*) >= 10 then round(avg(score - mid), 1) end
  from pairs group by exam;
$$;
revoke execute on function prediction_record() from public, anon, authenticated;
grant execute on function prediction_record() to service_role;

create table teacher_links (
  code text primary key check (length(code) >= 24),
  teacher_name text not null check (length(teacher_name) between 2 and 80),
  subject_ids text[] not null check (cardinality(subject_ids) > 0),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '60 days',
  closed_at timestamptz
);
alter table teacher_links enable row level security;
revoke all on teacher_links from anon, authenticated;

create table teacher_reviews (
  kind text not null check (kind in ('explanation', 'note')),
  ref_id text not null,
  code text not null references teacher_links(code) on delete cascade,
  verdict text not null check (verdict in ('ok', 'problem')),
  note text check (length(note) <= 1000),
  content_hash text not null,
  handled_at timestamptz,
  created_at timestamptz not null default now(),
  primary key (kind, ref_id, code)
);
create index teacher_reviews_open on teacher_reviews (created_at) where verdict = 'problem' and handled_at is null;
alter table teacher_reviews enable row level security;
revoke all on teacher_reviews from anon, authenticated;
