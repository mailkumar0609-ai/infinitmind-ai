-- 0042: the AI coordinator (src/lib/agents/coordinator.ts, src/lib/agent/coordinatorServer.ts).
--  plan_adjustments      bounded changes to a student's plan: light days, focus chapters, extra mock, pause, new target.
--                        Small ones start active (the student can undo); big ones wait for the student (pending).
--                        The daily mission job applies the active ones.
--  coordinator_messages  what the coordinator told the student and why (the event), shown on Today.
-- Writes go through the server (service role) after checking the student; students read their own rows.

create table plan_adjustments (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references auth.users(id) on delete cascade,
  kind text not null check (kind in ('light_days', 'focus_chapters', 'extra_mock', 'pause', 'change_target')),
  params jsonb not null default '{}',
  reason text not null,
  status text not null check (status in ('pending', 'active', 'declined', 'undone', 'done')),
  starts_on date not null,
  ends_on date not null,
  created_by text not null check (created_by in ('coordinator', 'rules', 'student')),
  created_at timestamptz not null default now(),
  decided_at timestamptz,
  check (ends_on >= starts_on)
);
create index on plan_adjustments (student_id, status, ends_on);
alter table plan_adjustments enable row level security;
create policy "read own adjustments" on plan_adjustments for select to authenticated using (student_id = auth.uid());
revoke all on plan_adjustments from anon, authenticated;
grant select on plan_adjustments to authenticated;

create table coordinator_messages (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references auth.users(id) on delete cascade,
  event text not null check (event in ('mock_below_plan', 'mock_above_plan', 'missed_days', 'checkpoint_missed', 'burnout_conflict', 'student_message')),
  -- an AI-written message, or a message key + values rendered in the student's language
  body text,
  msg_key text,
  vars jsonb not null default '{}',
  student_text text,
  adjustment_ids uuid[] not null default '{}',
  created_at timestamptz not null default now(),
  read_at timestamptz,
  check (body is not null or msg_key is not null)
);
create index on coordinator_messages (student_id, created_at desc);
alter table coordinator_messages enable row level security;
create policy "read own coordinator messages" on coordinator_messages for select to authenticated using (student_id = auth.uid());
revoke all on coordinator_messages from anon, authenticated;
grant select on coordinator_messages to authenticated;
