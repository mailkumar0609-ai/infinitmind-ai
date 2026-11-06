-- 0043: outreach — the agents reach the student at the right moment (src/lib/agents/outreach.ts).
--  push_subscriptions  a browser's Web Push address for one student (added when the student turns reminders on;
--                      removed when they turn them off, sign out, or the browser says it is gone)
--  nudges              every message sent (kind, channel) and when it was opened — for backing off when ignored
--                      and for measuring what helps. No message text is stored, only the kind and its numbers.
-- Writes go through the server (service role) after checking the student; students read their own rows.

create table push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references auth.users(id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  created_at timestamptz not null default now(),
  last_ok_at timestamptz,
  failures integer not null default 0
);
create index on push_subscriptions (student_id);
alter table push_subscriptions enable row level security;
revoke all on push_subscriptions from anon, authenticated; -- server only

create table nudges (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references auth.users(id) on delete cascade,
  kind text not null check (kind in ('coordinator', 'mission', 'streak', 'checkpoint', 'comeback')),
  channel text not null check (channel in ('push', 'email')),
  vars jsonb not null default '{}',
  sent_at timestamptz not null default now(),
  opened_at timestamptz
);
create index on nudges (student_id, sent_at desc);
alter table nudges enable row level security;
create policy "read own nudges" on nudges for select to authenticated using (student_id = auth.uid());
revoke all on nudges from anon, authenticated;
grant select on nudges to authenticated;
