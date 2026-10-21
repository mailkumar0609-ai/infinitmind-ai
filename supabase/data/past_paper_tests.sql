-- Shared practice tests: one per past NEET / AIPMT Biology paper, approved questions only, in paper order.
-- Time = 1 minute per question (as in the 90-question Biology mock). Idempotent: ids are derived from the paper id.
-- 2021–2024 papers are left out: their Section B ("answer any 10 of 15") needs its own marking pattern (S11).
-- Run with the service role (SQL editor or MCP). Safe to re-run.

with p as (
  select pp.id as paper_id, pp.year, pp.exam,
         md5('paper-test:' || pp.id)::uuid as test_id,
         count(*) filter (where q.status = 'approved') as n
    from papers pp
    join questions q on q.paper_id = pp.id
   where pp.year not between 2021 and 2024
     and q.subject_id in ('botany', 'zoology')
   group by pp.id, pp.year, pp.exam
)
insert into tests (id, kind, pattern_id, title, created_for, duration_min)
select test_id, 'mock', 'biology-pyq',
       format('%s %s · Biology (%s questions)', exam, year, n), null, n
  from p
 where n > 0
on conflict (id) do update set title = excluded.title, duration_min = excluded.duration_min;

insert into test_questions (test_id, question_id, position)
select md5('paper-test:' || q.paper_id)::uuid, q.id,
       row_number() over (partition by q.paper_id order by q.q_no)
  from questions q
  join papers pp on pp.id = q.paper_id
 where pp.year not between 2021 and 2024
   and q.status = 'approved'
   and q.subject_id in ('botany', 'zoology')
on conflict (test_id, question_id) do nothing;
