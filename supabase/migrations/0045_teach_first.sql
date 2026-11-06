-- 0045: teach first (src/lib/agents/teachFirst.ts). The daily mission carries a short lesson built from the student's
-- own mistakes: the NCERT lines behind them (text copied from ncert_lines), the approved revision card of each line,
-- one of the student's own wrong answers as a worked example, their trap tip, and the lines re-checked today.
-- teach_seen_at: when the student opened it (to measure whether learning first helps). Read with the mission (RLS:
-- own missions); written only by the server.
alter table daily_missions add column teach jsonb;
alter table daily_missions add column teach_seen_at timestamptz;
