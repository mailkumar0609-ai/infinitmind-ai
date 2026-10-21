-- Shared practice tests: one per past NEET / AIPMT Biology paper, approved questions only, in paper order.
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
