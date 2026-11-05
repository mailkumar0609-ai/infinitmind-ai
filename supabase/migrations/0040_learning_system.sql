-- 0040: the self-improving learning system (docs/AUTONOMY_PLAN.md, phase 4).
--  question_stats         item response theory per question, fitted weekly from real answers (scripts/ml/irt_fit.py)
--  student_ability        each student's ability on the same scale (the "digital twin" reads it)
--  option_misconceptions  the slip each wrong option catches (scripts/db/tag_distractors.ts, src/lib/misconception.ts)
--  experiment_state       winner of each rule experiment once the evidence is clear (scripts/ml/experiment_report.py)
--  classes, class_members a teacher's class: students join with a code; the teacher sees only class-level figures

create table question_stats (
  question_id text primary key references questions(id) on delete cascade,
  difficulty real not null,            -- Rasch b (logits); higher = harder
  discrimination real,                 -- point-biserial with ability; null when too few answers
  p_correct real not null check (p_correct between 0 and 1),
  n integer not null check (n >= 0),
  flag text check (flag in ('negative_discrimination', 'too_easy', 'too_hard')),
  updated_at timestamptz not null default now()
);
alter table question_stats enable row level security;
revoke all on question_stats from anon, authenticated; -- server only

create table student_ability (
  student_id uuid primary key references auth.users(id) on delete cascade,
  theta real not null,
  se real not null,
  n integer not null,
  updated_at timestamptz not null default now()
);
alter table student_ability enable row level security;
create policy "read own ability" on student_ability for select to authenticated using (student_id = auth.uid());
revoke all on student_ability from anon, authenticated;
grant select on student_ability to authenticated;

create table option_misconceptions (
  question_id text not null references questions(id) on delete cascade,
  label char(1) not null check (label in ('A', 'B', 'C', 'D')),
  misconception text not null check (misconception in ('sign', 'powerOfTen', 'factorTwo', 'reciprocal', 'pi', 'square', 'notTrap', 'combinationTrap')),
  primary key (question_id, label)
);
alter table option_misconceptions enable row level security;
revoke all on option_misconceptions from anon, authenticated; -- server only

create table experiment_state (
  name text primary key,
  winner text,
  decided_at timestamptz,
  summary jsonb not null default '{}'::jsonb
);
alter table experiment_state enable row level security;
revoke all on experiment_state from anon, authenticated; -- server only

create table classes (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (char_length(name) between 2 and 60),
  join_code text not null unique check (join_code ~ '^[A-Z0-9]{6}$'),
  created_at timestamptz not null default now()
);
alter table classes enable row level security;
create policy "owner reads own classes" on classes for select to authenticated using (owner_id = auth.uid());
revoke all on classes from anon, authenticated;
grant select on classes to authenticated; -- writes go through the server

create table class_members (
  class_id uuid not null references classes(id) on delete cascade,
  student_id uuid not null references auth.users(id) on delete cascade,
  joined_at timestamptz not null default now(),
  primary key (class_id, student_id)
);
alter table class_members enable row level security;
create policy "student reads own memberships" on class_members for select to authenticated using (student_id = auth.uid());
revoke all on class_members from anon, authenticated;
grant select on class_members to authenticated;
