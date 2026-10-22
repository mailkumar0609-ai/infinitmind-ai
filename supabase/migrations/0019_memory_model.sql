-- 0019: per-student memory model for NCERT lines (src/lib/lines.ts, MEMORY).
-- line_mastery gains stability_days (days until recall falls to 90%), last_review_at, reps, lapses and due_at (when the
-- line should be revised next). Existing rows are filled from their history (mastered → 21 days, else 2 or 0.5).
-- MASTERED now means stability ≥ 21 days and recall still ≥ 80%, i.e. now ≤ last review + 2.1179 × stability days
-- (0.9^(t/S) = 0.8 ⇔ t = S·ln0.8/ln0.9); FADING = was mastered, recall now below 80%.
-- line_reviews        every real answer on a line (card or question) with the recall the model predicted at that
--                     moment, so the model can be checked and tuned on what students really remember.
-- memory_calibration  predicted vs observed recall in 10 bands (server only; admin page and tuning).

alter table line_mastery
  add column stability_days real,
  add column last_review_at timestamptz,
  add column reps smallint not null default 0,
  add column lapses smallint not null default 0,
  add column due_at timestamptz;

update line_mastery
   set reps = correct_count + wrong_count,
       last_review_at = greatest(last_correct_at, last_wrong_at),
       stability_days = case when mastered_at is not null then 21 when correct_count > 0 then 2 else 0.5 end
 where correct_count + wrong_count > 0;
update line_mastery set due_at = last_review_at + stability_days * interval '1 day' where last_review_at is not null;
create index on line_mastery (student_id, due_at);

create table line_reviews (
  id bigint generated always as identity primary key,
  student_id uuid not null references auth.users(id) on delete cascade,
  line_id text not null references ncert_lines(id) on delete cascade,
  at timestamptz not null default now(),
  correct boolean not null,
  source text not null check (source in ('card', 'question')),
  elapsed_days real,
  predicted_recall real check (predicted_recall between 0 and 1)
);
create index on line_reviews (student_id, line_id, at);
create index on line_reviews (at) where predicted_recall is not null;
alter table line_reviews enable row level security;
create policy "read own line reviews" on line_reviews for select to authenticated using (student_id = auth.uid());

create or replace function line_coverage()
returns table (chapter_id text, tier text, total int, practised int, mastered int, fading int)
language sql stable security invoker set search_path = public as $$
  select l.chapter_id, l.tier,
         count(*)::int,
         count(m.line_id)::int,
         count(*) filter (where m.mastered_at is not null and now() <= m.last_review_at + m.stability_days * 2.1179 * interval '1 day')::int,
         count(*) filter (where m.mastered_at is not null and now() >  m.last_review_at + m.stability_days * 2.1179 * interval '1 day')::int
    from ncert_lines l
    left join line_mastery m on m.line_id = l.id and m.student_id = auth.uid()
   group by l.chapter_id, l.tier;
$$;

create or replace function read_first_progress(p_model text, p_year smallint, p_budget real)
returns table (chapter_id text, total int, practised int, mastered int, fading int)
language sql stable security invoker set search_path = public as $$
  select l.chapter_id,
         count(*)::int,
         count(m.line_id)::int,
         count(*) filter (where m.mastered_at is not null and now() <= m.last_review_at + m.stability_days * 2.1179 * interval '1 day')::int,
         count(*) filter (where m.mastered_at is not null and now() >  m.last_review_at + m.stability_days * 2.1179 * interval '1 day')::int
    from line_forecasts f
    join ncert_lines l on l.id = f.line_id
    left join line_mastery m on m.line_id = l.id and m.student_id = auth.uid()
   where f.model_version = p_model and f.target_year = p_year and f.read_pct <= p_budget
   group by l.chapter_id;
$$;

create function memory_calibration(p_days int default 90)
returns table (band text, answers int, predicted real, observed real)
language sql stable security definer set search_path = public as $$
  select to_char(b / 10.0, 'FM0.0') || '–' || to_char((b + 1) / 10.0, 'FM0.0'),
         count(*)::int, avg(predicted_recall)::real, avg(correct::int)::real
    from (select predicted_recall, correct, floor(least(predicted_recall, 0.999) * 10)::int as b
            from line_reviews
           where predicted_recall is not null and at >= now() - p_days * interval '1 day') r
   group by b
   order by b;
$$;
revoke execute on function memory_calibration(int) from public, anon, authenticated;
grant execute on function memory_calibration(int) to service_role;
