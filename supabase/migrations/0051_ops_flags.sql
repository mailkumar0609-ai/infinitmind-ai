-- 0051: switches the self-healing agent turns on and off by itself (src/lib/ops.ts, src/lib/agents/healer.ts):
--   ai_saver    the AI provider refused for quota: background AI pauses, students use the backup model, until the reset
--   email_down  the mail server refuses: reminders go by push only, one test e-mail a day decides when it is back
-- Service role only (no student access). Every change is also logged in agent_events (agent 'healer').
create table if not exists ops_flags (
  key text primary key,
  value jsonb not null default '{}'::jsonb,
  reason text,
  set_at timestamptz not null default now(),
  until timestamptz
);
alter table ops_flags enable row level security;
