-- Target NEET score set by the student (Goal Agent, src/lib/agents/goalAgent.ts). Null = no goal yet.
-- Out of 720 (180 questions × 4). Students may change only their own (RLS on profiles + this column grant).
alter table profiles add column target_score smallint check (target_score between 100 and 720);
grant update (target_score) on profiles to authenticated;
