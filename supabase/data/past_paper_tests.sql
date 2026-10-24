-- Shared practice tests: one per past NEET / AIPMT paper (Biology; Physics and Chemistry below), approved questions only, in paper order.
-- Idempotent: ids are derived from the paper id. Run with the service role (SQL editor or MCP). Safe to re-run.
--   * Most papers: pattern 'biology-pyq', 1 minute per question.
--   * 2021–2024: pattern 'biology-pyq-2021' (Section B: answer any 10 of 15 per subject, src/config/neetPattern.ts),
--     90 minutes for the 90 evaluated questions.
-- Questions with a disputed key stay in the test (they are part of the paper) but are not counted by the Marker.

with p as (
  select pp.id as paper_id, pp.year, pp.exam,
         md5('paper-test:' || pp.id)::uuid as test_id,
         (pp.year between 2021 and 2024) as section_b,
         count(*) filter (where q.status = 'approved') as n
    from papers pp
    join questions q on q.paper_id = pp.id
   where q.subject_id in ('botany', 'zoology')
   group by pp.id, pp.year, pp.exam
)
insert into tests (id, kind, pattern_id, title, created_for, duration_min)
select test_id, 'mock',
       case when section_b then 'biology-pyq-2021' else 'biology-pyq' end,
       case when section_b then format('%s %s · Biology (%s questions, Section B: answer 10 of 15)', exam, year, n)
            else format('%s %s · Biology (%s questions)', exam, year, n) end,
       null,
       case when section_b then 90 else n end
  from p
 where n > 0
on conflict (id) do update
  set title = excluded.title, duration_min = excluded.duration_min, pattern_id = excluded.pattern_id;

insert into test_questions (test_id, question_id, position)
select md5('paper-test:' || q.paper_id)::uuid, q.id,
       row_number() over (partition by q.paper_id order by q.q_no)
  from questions q
 where q.status = 'approved'
   and q.subject_id in ('botany', 'zoology')
   and q.paper_id is not null
on conflict (test_id, question_id) do nothing;

-- Physics and Chemistry (full NEET, 2026-10-24): one test per paper and subject, approved questions only (the
-- import approves only questions whose text passed the damage checks, so a test can be shorter than the printed
-- part). Patterns 'physics-pyq' / 'chemistry-pyq', and '…-pyq-2021' for 2021–2024 (Section B: answer any 10 of 15;
-- Physics Q36–50, Chemistry Q86–100). 1 minute per evaluated question. Papers with fewer than 10 such questions get
-- no test.
with p as (
  select pp.id as paper_id, pp.year, pp.exam, q.subject_id,
         md5('paper-test:' || pp.id || ':' || q.subject_id)::uuid as test_id,
         (pp.year between 2021 and 2024) as section_b,
         count(*) as n,
         count(*) filter (where (q.subject_id = 'physics' and q.q_no between 36 and 50)
                             or (q.subject_id = 'chemistry' and q.q_no between 86 and 100)) as n_b
    from papers pp
    join questions q on q.paper_id = pp.id
   where q.subject_id in ('physics', 'chemistry')
     and q.status = 'approved'
   group by pp.id, pp.year, pp.exam, q.subject_id
)
insert into tests (id, kind, pattern_id, title, created_for, duration_min)
select test_id, 'mock',
       subject_id || case when section_b then '-pyq-2021' else '-pyq' end,
       format('%s %s · %s (%s questions%s)', exam, year, initcap(subject_id), n,
              case when section_b then ', Section B: answer 10 of 15' else '' end),
       null,
       case when section_b then n - greatest(n_b - 10, 0) else n end
  from p
 where n >= 10
on conflict (id) do update
  set title = excluded.title, duration_min = excluded.duration_min, pattern_id = excluded.pattern_id;

insert into test_questions (test_id, question_id, position)
select t.id, q.id, row_number() over (partition by q.paper_id, q.subject_id order by q.q_no)
  from questions q
  join tests t on t.id = md5('paper-test:' || q.paper_id || ':' || q.subject_id)::uuid
 where q.status = 'approved'
   and q.subject_id in ('physics', 'chemistry')
   and q.paper_id is not null
on conflict (test_id, question_id) do nothing;
