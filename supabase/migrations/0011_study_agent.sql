-- 0011: Study Agent (autonomous daily missions).
-- daily_missions: one mission per student per day (India date). The agent decides it (focus concepts, review of past
--   mistakes, mock day) and builds its test without the student asking. Students read their own; only the server
--   (service role) writes.
-- agent_events: what the agents did and why (transparency + debugging). Students read their own events.
-- Only students whose progress may be tracked (can_track: adults, or minors with parental consent) get missions;
-- that is enforced in the server code that creates them.

create table daily_missions (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references auth.users(id) on delete cascade,
  mission_date date not null,
  kind text not null check (kind in ('warmup', 'focus', 'review', 'mock')),
  status text not null default 'ready' check (status in ('ready', 'started', 'done', 'expired')),
  test_id uuid references tests(id) on delete set null,
  attempt_id uuid references attempts(id) on delete set null,
  focus jsonb not null default '[]'::jsonb,       -- [{conceptId, chapterId, name, mastery, probability}]
  reasons jsonb not null default '[]'::jsonb,     -- [{key, vars}] i18n keys explaining the decision
  review_count smallint not null default 0,       -- earlier mistakes brought back for another try
  score smallint,
  max_score smallint,
  created_at timestamptz not null default now(),
  completed_at timestamptz,
  unique (student_id, mission_date)
);
create index on daily_missions (student_id, mission_date desc);
alter table daily_missions enable row level security;
create policy "read own missions" on daily_missions for select to authenticated using (student_id = auth.uid());

create table agent_events (
  id bigint generated always as identity primary key,
  student_id uuid references auth.users(id) on delete cascade,
  agent text not null,                            -- 'study', 'coach', 'marker', ...
  action text not null,                           -- 'mission_created', 'mission_done', 'skipped_no_consent', ...
  detail jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index on agent_events (student_id, created_at desc);
alter table agent_events enable row level security;
create policy "read own agent events" on agent_events for select to authenticated using (student_id = auth.uid());
