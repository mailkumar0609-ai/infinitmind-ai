-- 0018: automation plumbing (docs/AUTOMATION.md).
-- agent_runs      one row per run of a scheduled job (daily / weekly crons, content agent, GitHub data pipeline):
--                 when, ok or not, a small JSON summary, the error. Failures email the admins; the weekly digest
--                 summarises them. Server only.
-- llm_usage       LLM calls and tokens per day and purpose, written through record_llm_usage() by the server, so a
--                 monthly token budget can stop automatic generation before it costs too much. Server only.
-- active_models   which forecast model the app uses for each kind (concept / section / line) and target year. The
--                 data pipeline promotes a new model here only when it beats the current one on past papers, so a
--                 better model goes live without a code change. Readable by signed-in users (model names only).

create table agent_runs (
  id uuid primary key default gen_random_uuid(),
  job text not null,
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  ok boolean,
  summary jsonb,
  error text
);
create index on agent_runs (job, started_at desc);
alter table agent_runs enable row level security;

create table llm_usage (
  day date not null,
  purpose text not null,
  calls integer not null default 0,
  input_tokens bigint not null default 0,
  output_tokens bigint not null default 0,
  primary key (day, purpose)
);
alter table llm_usage enable row level security;

create function record_llm_usage(p_purpose text, p_input integer, p_output integer)
returns void language sql security definer set search_path = public as $$
  insert into llm_usage (day, purpose, calls, input_tokens, output_tokens)
  values ((now() at time zone 'Asia/Kolkata')::date, p_purpose, 1, greatest(p_input, 0), greatest(p_output, 0))
  on conflict (day, purpose) do update
    set calls = llm_usage.calls + 1,
        input_tokens = llm_usage.input_tokens + excluded.input_tokens,
        output_tokens = llm_usage.output_tokens + excluded.output_tokens;
$$;
revoke execute on function record_llm_usage(text, integer, integer) from public, anon, authenticated;
grant execute on function record_llm_usage(text, integer, integer) to service_role;

create table active_models (
  kind text primary key check (kind in ('concept', 'section', 'line')),
  model_version text not null,
  target_year smallint not null,
  metrics jsonb,
  promoted_at timestamptz not null default now(),
  previous_version text
);
alter table active_models enable row level security;
create policy "read active models" on active_models for select to authenticated using (true);

insert into active_models (kind, model_version, target_year) values
  ('concept', 's7-recency-v3', 2027),
  ('section', 'sec-recency-v1', 2027),
  ('line', 'line-mix-v1', 2027);
